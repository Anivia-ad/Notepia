package org.backend.service;

import org.backend.vo.AvatarUploadVO;
import org.springframework.core.io.Resource;
import org.springframework.http.MediaType;
import org.springframework.web.multipart.MultipartFile;

import java.util.Optional;

/**
 * 本地头像存储与受控只读访问服务。
 */
public interface AvatarStorageService {

    /**
     * 校验并持久化用户头像文件，同时更新用户资料中的头像相对路径。
     */
    AvatarUploadVO uploadAvatar(Integer userId, MultipartFile file);

    /**
     * 按白名单文件名加载本地头像资源（防路径穿越）。
     */
    Optional<LoadedAvatar> loadAvatar(String filename);

    record LoadedAvatar(Resource resource, MediaType mediaType, long contentLength) {
    }
}
