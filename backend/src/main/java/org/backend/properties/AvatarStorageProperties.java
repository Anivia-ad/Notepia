package org.backend.properties;

import cn.hutool.core.util.StrUtil;
import lombok.Data;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

import java.nio.file.Path;

/**
 * 本地用户头像存储配置属性。
 */
@Data
@Component
@ConfigurationProperties(prefix = "notepia.storage.avatar")
public class AvatarStorageProperties {

    private static final long DEFAULT_MAX_SIZE_BYTES = 2L * 1024 * 1024;
    private static final String DEFAULT_DIR = "./uploads/avatars";

    /**
     * 本地头像存储目录。
     */
    private String dir = DEFAULT_DIR;

    /**
     * 单文件最大字节数（默认 2MB）。
     */
    private long maxSizeBytes = DEFAULT_MAX_SIZE_BYTES;

    public Path resolveBaseDir() {
        String configuredDir = StrUtil.blankToDefault(StrUtil.trim(dir), DEFAULT_DIR);
        return Path.of(configuredDir).toAbsolutePath().normalize();
    }

    public long resolveMaxSizeBytes() {
        return maxSizeBytes > 0 ? maxSizeBytes : DEFAULT_MAX_SIZE_BYTES;
    }
}
