package org.backend.service.impl;

import cn.hutool.core.util.StrUtil;
import lombok.extern.slf4j.Slf4j;
import org.backend.entity.User;
import org.backend.exception.BusinessException;
import org.backend.mapper.UserMapper;
import org.backend.properties.AvatarStorageProperties;
import org.backend.service.AvatarStorageService;
import org.backend.vo.AvatarUploadVO;
import org.springframework.core.io.FileSystemResource;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.time.LocalDateTime;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;

import static org.backend.constant.MessageConstant.*;

@Slf4j
@Service
public class AvatarStorageServiceImpl implements AvatarStorageService {

    public static final String PUBLIC_URL_PREFIX = "/api/files/avatars/";
    private static final Pattern SAFE_FILENAME_PATTERN =
            Pattern.compile("^[a-zA-Z0-9_-]+\\.(jpg|jpeg|png|webp|gif)$");
    private static final MediaType MEDIA_TYPE_WEBP = MediaType.parseMediaType("image/webp");

    private final AvatarStorageProperties properties;
    private final UserMapper userMapper;

    public AvatarStorageServiceImpl(AvatarStorageProperties properties, UserMapper userMapper) {
        this.properties = properties;
        this.userMapper = userMapper;
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public AvatarUploadVO uploadAvatar(Integer userId, MultipartFile file) {
        if (userId == null) {
            throw new BusinessException(USER_NOT_FOUND);
        }

        User existing = userMapper.getUserById(userId);
        if (existing == null) {
            throw new BusinessException(USER_NOT_FOUND);
        }

        if (file == null || file.isEmpty()) {
            throw new BusinessException(AVATAR_FILE_REQUIRED);
        }

        long maxSizeBytes = properties.resolveMaxSizeBytes();
        if (file.getSize() > maxSizeBytes) {
            throw new BusinessException(AVATAR_FILE_TOO_LARGE);
        }

        byte[] content = readBoundedBytes(file, maxSizeBytes);
        String extension = detectImageExtension(content);
        if (extension == null) {
            throw new BusinessException(AVATAR_FILE_TYPE_INVALID);
        }

        Path baseDir = properties.resolveBaseDir();
        String filename = "u" + userId + "_" + UUID.randomUUID().toString().replace("-", "") + "." + extension;
        Path targetPath = baseDir.resolve(filename).normalize();
        if (!targetPath.startsWith(baseDir)) {
            throw new BusinessException(AVATAR_UPLOAD_FAILED);
        }

        try {
            Files.createDirectories(baseDir);
            Files.write(targetPath, content, StandardOpenOption.CREATE_NEW);
        } catch (IOException e) {
            log.warn("写入头像文件失败: userId={}, error={}", userId, e.getMessage());
            throw new BusinessException(AVATAR_UPLOAD_FAILED, e);
        }

        String publicPath = PUBLIC_URL_PREFIX + filename;
        String previousAvatar = existing.getAvatar();

        try {
            User updateUser = User.builder()
                    .id(userId)
                    .avatar(publicPath)
                    .updateTime(LocalDateTime.now())
                    .build();
            int affectedRows = userMapper.update(updateUser);
            if (affectedRows == 0) {
                throw new BusinessException(USER_UPDATE_FAILED);
            }
        } catch (RuntimeException e) {
            deleteQuietly(targetPath, "回滚删除新头像文件失败");
            throw e;
        }

        scheduleOrDeleteOldAvatar(baseDir, previousAvatar, publicPath, targetPath);
        return new AvatarUploadVO(publicPath);
    }

    @Override
    public Optional<LoadedAvatar> loadAvatar(String filename) {
        if (StrUtil.isBlank(filename) || !SAFE_FILENAME_PATTERN.matcher(filename).matches()) {
            return Optional.empty();
        }

        Path baseDir = properties.resolveBaseDir();
        Path target = baseDir.resolve(filename).normalize();
        if (!target.startsWith(baseDir)
                || Files.isSymbolicLink(target)
                || !Files.isRegularFile(target)
                || !Files.isReadable(target)) {
            return Optional.empty();
        }

        MediaType mediaType = resolveMediaType(filename);
        if (mediaType == null) {
            return Optional.empty();
        }

        try {
            long size = Files.size(target);
            return Optional.of(new LoadedAvatar(new FileSystemResource(target), mediaType, size));
        } catch (IOException e) {
            log.warn("读取本地头像大小失败: filename={}", filename, e);
            return Optional.empty();
        }
    }

    private void scheduleOrDeleteOldAvatar(
            Path baseDir,
            String previousAvatar,
            String currentAvatar,
            Path newFilePath) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCompletion(int status) {
                    if (status == TransactionSynchronization.STATUS_COMMITTED) {
                        deleteOldLocalAvatar(baseDir, previousAvatar, currentAvatar);
                    } else {
                        deleteQuietly(newFilePath, "事务未提交清理新头像文件失败");
                    }
                }
            });
            return;
        }
        deleteOldLocalAvatar(baseDir, previousAvatar, currentAvatar);
    }

    private void deleteOldLocalAvatar(Path baseDir, String previousAvatar, String currentAvatar) {
        if (StrUtil.isBlank(previousAvatar)
                || !previousAvatar.startsWith(PUBLIC_URL_PREFIX)
                || StrUtil.equals(previousAvatar, currentAvatar)) {
            return;
        }

        String oldFilename = previousAvatar.substring(PUBLIC_URL_PREFIX.length());
        if (!SAFE_FILENAME_PATTERN.matcher(oldFilename).matches()) {
            return;
        }

        Path oldPath = baseDir.resolve(oldFilename).normalize();
        if (!oldPath.startsWith(baseDir) || Files.isSymbolicLink(oldPath)) {
            return;
        }

        deleteQuietly(oldPath, "清理旧头像文件失败");
    }

    private void deleteQuietly(Path path, String warningContext) {
        try {
            Files.deleteIfExists(path);
        } catch (IOException e) {
            log.warn("{}: path={}, error={}", warningContext, path.getFileName(), e.getMessage());
        }
    }

    private byte[] readBoundedBytes(MultipartFile file, long maxSizeBytes) {
        try (InputStream input = file.getInputStream();
             ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[8192];
            long totalRead = 0;
            int read;
            while ((read = input.read(buffer)) != -1) {
                totalRead += read;
                if (totalRead > maxSizeBytes) {
                    throw new BusinessException(AVATAR_FILE_TOO_LARGE);
                }
                output.write(buffer, 0, read);
            }
            if (totalRead == 0) {
                throw new BusinessException(AVATAR_FILE_REQUIRED);
            }
            return output.toByteArray();
        } catch (BusinessException e) {
            throw e;
        } catch (IOException e) {
            log.warn("读取上传头像流失败: {}", e.getMessage());
            throw new BusinessException(AVATAR_UPLOAD_FAILED, e);
        }
    }

    private String detectImageExtension(byte[] bytes) {
        if (bytes.length >= 3
                && (bytes[0] & 0xFF) == 0xFF
                && (bytes[1] & 0xFF) == 0xD8
                && (bytes[2] & 0xFF) == 0xFF) {
            return "jpg";
        }
        if (bytes.length >= 8
                && (bytes[0] & 0xFF) == 0x89
                && bytes[1] == 0x50
                && bytes[2] == 0x4E
                && bytes[3] == 0x47
                && bytes[4] == 0x0D
                && bytes[5] == 0x0A
                && bytes[6] == 0x1A
                && bytes[7] == 0x0A) {
            return "png";
        }
        if (bytes.length >= 6
                && bytes[0] == 'G'
                && bytes[1] == 'I'
                && bytes[2] == 'F'
                && bytes[3] == '8'
                && (bytes[4] == '7' || bytes[4] == '9')
                && bytes[5] == 'a') {
            return "gif";
        }
        if (bytes.length >= 12
                && bytes[0] == 'R'
                && bytes[1] == 'I'
                && bytes[2] == 'F'
                && bytes[3] == 'F'
                && bytes[8] == 'W'
                && bytes[9] == 'E'
                && bytes[10] == 'B'
                && bytes[11] == 'P') {
            return "webp";
        }
        return null;
    }

    private MediaType resolveMediaType(String filename) {
        int dotIndex = filename.lastIndexOf('.');
        if (dotIndex < 0) {
            return null;
        }
        String ext = filename.substring(dotIndex + 1).toLowerCase(Locale.ROOT);
        return switch (ext) {
            case "jpg", "jpeg" -> MediaType.IMAGE_JPEG;
            case "png" -> MediaType.IMAGE_PNG;
            case "gif" -> MediaType.IMAGE_GIF;
            case "webp" -> MEDIA_TYPE_WEBP;
            default -> null;
        };
    }
}
