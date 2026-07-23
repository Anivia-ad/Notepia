package org.backend.config;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.Data;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Component;
import org.springframework.validation.annotation.Validated;

import java.time.Duration;

@Data
@Component
@Validated
@ConfigurationProperties(prefix = "notepia.content-compliance")
public class ContentComplianceProperties {

    @NotNull
    private Resource sensitiveWordsLocation =
            new ClassPathResource("compliance/sensitive-words.txt");

    @NotNull
    private Resource splitCharacterMapLocation =
            new ClassPathResource("compliance/split-character-map.txt");

    @NotNull
    private Resource variantCharacterMapLocation =
            new ClassPathResource("compliance/variant-character-map.txt");

    @NotNull
    private Resource pinyinConfirmationRulesLocation =
            new ClassPathResource("compliance/pinyin-confirmation-rules.txt");

    @Min(3)
    @Max(64)
    private int minPinyinKeywordLength = 5;

    @Min(1024)
    @Max(65536)
    private int chunkSize = 8192;

    @NotNull
    private Duration scanTimeout = Duration.ofMillis(500);
}