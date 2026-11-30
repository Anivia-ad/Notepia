package org.backend.controller;

import org.backend.service.AvatarStorageService;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 头像本地文件受控只读控制器（在关闭默认静态资源映射的前提下暴露白名单头像读取）。
 */
@RestController
@RequestMapping("/api/files/avatars")
public class AvatarFileController {

    private static final String CACHE_CONTROL_VALUE = "public, max-age=604800";

    private final AvatarStorageService avatarStorageService;

    public AvatarFileController(AvatarStorageService avatarStorageService) {
        this.avatarStorageService = avatarStorageService;
    }

    @GetMapping("/{filename}")
    public ResponseEntity<Resource> getAvatar(@PathVariable String filename) {
        return avatarStorageService.loadAvatar(filename)
                .map(loaded -> ResponseEntity.ok()
                        .contentType(loaded.mediaType())
                        .contentLength(loaded.contentLength())
                        .header("X-Content-Type-Options", "nosniff")
                        .header(HttpHeaders.CACHE_CONTROL, CACHE_CONTROL_VALUE)
                        .body(loaded.resource()))
                .orElseGet(() -> ResponseEntity.notFound().build());
    }
}
