package org.backend.service.impl;

import org.backend.entity.User;
import org.backend.exception.BusinessException;
import org.backend.mapper.UserMapper;
import org.backend.properties.AvatarStorageProperties;
import org.backend.service.AvatarStorageService.LoadedAvatar;
import org.backend.vo.AvatarUploadVO;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.mockito.ArgumentCaptor;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Optional;
import java.util.stream.Stream;

import static org.backend.constant.MessageConstant.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class AvatarStorageServiceImplTest {

    private static final byte[] JPEG_BYTES = new byte[]{(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 0x00, 0x10};
    private static final byte[] PNG_BYTES = new byte[]{(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00};
    private static final byte[] GIF_BYTES = "GIF89a\u0001\u0000\u0001\u0000".getBytes(StandardCharsets.ISO_8859_1);
    private static final byte[] WEBP_BYTES = new byte[]{
            'R', 'I', 'F', 'F', 0x12, 0x00, 0x00, 0x00, 'W', 'E', 'B', 'P', 'V', 'P', '8', ' '
    };

    @TempDir
    Path tempDir;

    private final UserMapper userMapper = mock(UserMapper.class);
    private AvatarStorageProperties properties;
    private AvatarStorageServiceImpl service;

    @BeforeEach
    void setUp() {
        properties = new AvatarStorageProperties();
        properties.setDir(tempDir.toString());
        properties.setMaxSizeBytes(2L * 1024 * 1024);
        service = new AvatarStorageServiceImpl(properties, userMapper);
    }

    @Test
    void detectsSupportedMagicBytesAndIgnoresClientFilename() throws IOException {
        when(userMapper.getUserById(7)).thenReturn(User.builder().id(7).avatar("/images/default-avatar.png").build());
        when(userMapper.update(any(User.class))).thenReturn(1);

        assertMagicUpload(JPEG_BYTES, "../../evil.svg", "text/html", ".jpg");
        assertMagicUpload(PNG_BYTES, "avatar.exe", "application/octet-stream", ".png");
        assertMagicUpload(GIF_BYTES, "anim.bin", "text/plain", ".gif");
        assertMagicUpload(WEBP_BYTES, "photo", "image/jpeg", ".webp");
    }

    private void assertMagicUpload(byte[] bytes, String clientFilename, String contentType, String expectedExt)
            throws IOException {
        MockMultipartFile file = new MockMultipartFile("file", clientFilename, contentType, bytes);
        AvatarUploadVO vo = service.uploadAvatar(7, file);

        assertNotNull(vo);
        assertTrue(vo.getAvatar().startsWith("/api/files/avatars/u7_"));
        assertTrue(vo.getAvatar().endsWith(expectedExt));

        String storedFilename = vo.getAvatar().substring("/api/files/avatars/".length());
        Path storedPath = tempDir.resolve(storedFilename);
        assertTrue(Files.isRegularFile(storedPath));
        assertArrayEquals(bytes, Files.readAllBytes(storedPath));
    }

    @Test
    void rejectsNullEmptyOversizedAndFakeExtensionFilesWithoutWritingToDisk() throws IOException {
        when(userMapper.getUserById(9)).thenReturn(User.builder().id(9).avatar("/images/default-avatar.png").build());

        BusinessException nullEx = assertThrows(BusinessException.class, () -> service.uploadAvatar(9, null));
        assertEquals(AVATAR_FILE_REQUIRED, nullEx.getMessage());

        MockMultipartFile emptyFile = new MockMultipartFile("file", "a.png", "image/png", new byte[0]);
        BusinessException emptyEx = assertThrows(BusinessException.class, () -> service.uploadAvatar(9, emptyFile));
        assertEquals(AVATAR_FILE_REQUIRED, emptyEx.getMessage());

        properties.setMaxSizeBytes(8);
        MockMultipartFile largeFile = new MockMultipartFile("file", "big.png", "image/png", PNG_BYTES);
        BusinessException largeEx = assertThrows(BusinessException.class, () -> service.uploadAvatar(9, largeFile));
        assertEquals(AVATAR_FILE_TOO_LARGE, largeEx.getMessage());
        properties.setMaxSizeBytes(2L * 1024 * 1024);

        MockMultipartFile svgDisguisedAsPng = new MockMultipartFile(
                "file",
                "fake.png",
                "image/png",
                "<svg onload=alert(1)></svg>".getBytes(StandardCharsets.UTF_8)
        );
        BusinessException fakeEx = assertThrows(BusinessException.class, () -> service.uploadAvatar(9, svgDisguisedAsPng));
        assertEquals(AVATAR_FILE_TYPE_INVALID, fakeEx.getMessage());

        try (Stream<Path> files = Files.list(tempDir)) {
            assertEquals(0, files.count());
        }
        verify(userMapper, never()).update(any());
    }

    @Test
    void deletesPreviousLocalAvatarOnSuccessWhilePreservingDefaultAndExternalUrls() throws IOException {
        Path oldLocalFile = tempDir.resolve("u5_oldavatar.png");
        Files.write(oldLocalFile, PNG_BYTES);

        when(userMapper.getUserById(5)).thenReturn(User.builder().id(5).avatar("/api/files/avatars/u5_oldavatar.png").build());
        when(userMapper.update(any(User.class))).thenReturn(1);

        AvatarUploadVO firstVo = service.uploadAvatar(5, new MockMultipartFile("file", "new.jpg", "image/jpeg", JPEG_BYTES));
        assertFalse(Files.exists(oldLocalFile));
        assertTrue(Files.exists(tempDir.resolve(firstVo.getAvatar().substring("/api/files/avatars/".length()))));

        ArgumentCaptor<User> userCaptor = ArgumentCaptor.forClass(User.class);
        verify(userMapper).update(userCaptor.capture());
        assertEquals(firstVo.getAvatar(), userCaptor.getValue().getAvatar());

        // 外部 URL 不会被当作本地文件删除
        when(userMapper.getUserById(6)).thenReturn(User.builder().id(6).avatar("https://cdn.example.com/u6.png").build());
        AvatarUploadVO extVo = service.uploadAvatar(6, new MockMultipartFile("file", "u6.png", "image/png", PNG_BYTES));
        assertTrue(Files.exists(tempDir.resolve(extVo.getAvatar().substring("/api/files/avatars/".length()))));
    }

    @Test
    void rollsBackWrittenFileWhenUserUpdateFails() throws IOException {
        when(userMapper.getUserById(3)).thenReturn(User.builder().id(3).avatar("/images/default-avatar.png").build());
        when(userMapper.update(any(User.class))).thenReturn(0);

        MockMultipartFile file = new MockMultipartFile("file", "a.png", "image/png", PNG_BYTES);
        BusinessException ex = assertThrows(BusinessException.class, () -> service.uploadAvatar(3, file));
        assertEquals(USER_UPDATE_FAILED, ex.getMessage());

        try (Stream<Path> files = Files.list(tempDir)) {
            List<Path> remaining = files.toList();
            assertTrue(remaining.isEmpty());
        }
    }

    @Test
    void loadAvatarEnforcesWhitelistAndReturnsAccurateMediaType() throws IOException {
        Path validPng = tempDir.resolve("u12_abc123.png");
        Files.write(validPng, PNG_BYTES);
        Path validWebp = tempDir.resolve("u12_abc123.webp");
        Files.write(validWebp, WEBP_BYTES);
        Path disallowedSvg = tempDir.resolve("u12_abc123.svg");
        Files.writeString(disallowedSvg, "<svg/>");

        Optional<LoadedAvatar> loadedPng = service.loadAvatar("u12_abc123.png");
        assertTrue(loadedPng.isPresent());
        assertEquals(MediaType.IMAGE_PNG, loadedPng.get().mediaType());
        assertEquals(PNG_BYTES.length, loadedPng.get().contentLength());

        Optional<LoadedAvatar> loadedWebp = service.loadAvatar("u12_abc123.webp");
        assertTrue(loadedWebp.isPresent());
        assertEquals(MediaType.parseMediaType("image/webp"), loadedWebp.get().mediaType());

        assertTrue(service.loadAvatar("missing.png").isEmpty());
        assertTrue(service.loadAvatar("u12_abc123.svg").isEmpty());
        assertTrue(service.loadAvatar("../u12_abc123.png").isEmpty());
        assertTrue(service.loadAvatar("a..b.png").isEmpty());
    }
}
