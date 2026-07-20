package org.backend.service.impl;

import jakarta.annotation.PostConstruct;
import lombok.extern.slf4j.Slf4j;
import org.backend.enums.ComplianceMatchType;
import org.backend.enums.ComplianceRiskLevel;
import org.backend.exception.BusinessException;
import org.backend.service.ContentComplianceService;
import org.backend.utils.ComplianceTextNormalizer;
import org.backend.utils.SensitiveWordMatcher;
import org.backend.vo.ComplianceDetectionResult;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Service;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.*;

import static org.backend.constant.MessageConstant.CONTENT_CONTAINS_SENSITIVE_WORDS;

@Slf4j
@Service
public class ContentComplianceServiceImpl
        implements ContentComplianceService {

    private static final char UTF8_BOM = '\uFEFF';

    @Value("${notepia.content-compliance."
            + "sensitive-words-location:"
            + "classpath:compliance/sensitive-words.txt}")
    private Resource sensitiveWordsResource;

    @Value("${notepia.content-compliance."
            + "split-character-map-location:"
            + "classpath:compliance/split-character-map.txt}")
    private Resource splitCharacterMapResource;

    @Value("${notepia.content-compliance."
            + "variant-character-map-location:"
            + "classpath:compliance/variant-character-map.txt}")
    private Resource variantCharacterMapResource;

    /**
     * 过短的拼音关键词误报率较高。
     * <p>
     * 默认只有长度大于等于 5 的拼音关键词
     * 才会进入拼音 AC 自动机。
     */
    @Value("${notepia.content-compliance."
            + "min-pinyin-keyword-length:5}")
    private int minPinyinKeywordLength;

    /**
     * 当前正在使用的完整运行时快照。
     * <p>
     * reload 时先完整构建新快照，最后再替换引用，
     * 防止请求线程读到新旧 matcher 混合状态。
     */
    private volatile ComplianceRuntime runtime =
            ComplianceRuntime.empty();

    /**
     * Spring 完成 @Value 注入后加载配置。
     */
    @PostConstruct
    void initialize() {
        reload();
    }

    /**
     * 检测用户提交的文本。
     * <p>
     * 检测顺序：
     * 1. Unicode、繁简、符号和拆字归一化通道
     * 2. 拼音/谐音通道
     */
    @Override
    public ComplianceDetectionResult detect(String content) {
        if (content == null || content.isBlank()) {
            return ComplianceDetectionResult.safe();
        }

        /*
         * 每次检测只读取一次 volatile 字段，
         * 确保本次请求始终使用同一个完整快照。
         */
        ComplianceRuntime currentRuntime = runtime;

        String canonicalText =
                currentRuntime.normalizer()
                        .canonicalize(content);

        if (currentRuntime.canonicalMatcher()
                .contains(canonicalText)) {
            return ComplianceDetectionResult.hit(
                    ComplianceRiskLevel.HIGH,
                    ComplianceMatchType.CANONICAL
            );
        }

        String pinyinText =
                currentRuntime.normalizer()
                        .toPinyin(canonicalText);

        if (currentRuntime.pinyinMatcher()
                .contains(pinyinText)) {
            return ComplianceDetectionResult.hit(
                    ComplianceRiskLevel.MEDIUM,
                    ComplianceMatchType.PINYIN
            );
        }

        return ComplianceDetectionResult.safe();
    }

    /**
     * 供 NoteServiceImpl、CommentServiceImpl 调用。
     * <p>
     * 命中时抛出统一业务异常，不返回具体命中词。
     */
    @Override
    public void validate(String content) {
        ComplianceDetectionResult result = detect(content);

        if (!result.hit()) {
            return;
        }

        /*
         * 拼音命中当前只作为候选，不直接拒绝。
         *
         * 后续只有经过上下文、边界或规则二次确认后，
         * 才能把结果升级为 HIGH。
         */
        if (!result.shouldReject()) {
            log.debug(
                    "内容合规候选命中：matchType={}, riskLevel={}",
                    result.complianceMatchType(),
                    result.complianceRiskLevel()
            );
            return;
        }

        log.warn(
                "内容合规校验未通过：matchType={}, riskLevel={}",
                result.complianceMatchType(),
                result.complianceRiskLevel()
        );

        throw new BusinessException(
                CONTENT_CONTAINS_SENSITIVE_WORDS
        );
    }

    /**
     * 重新加载词库和映射配置。
     * <p>
     * 当前只在应用启动时调用。
     * 后续 Story 8.2 可以由管理员重载接口调用，
     * 但不能直接对公网开放。
     */
    public synchronized void reload() {
        List<String> rawSensitiveWords =
                loadLines(sensitiveWordsResource);

        Map<String, String> replacementMap =
                new LinkedHashMap<>();

        /*
         * 先加载拆字映射。
         */
        replacementMap.putAll(
                loadReplacementMap(
                        splitCharacterMapResource
                )
        );

        /*
         * 再加载异体字/形近字映射。
         *
         * 如果 key 重复，后加载的变体映射覆盖拆字映射。
         */
        replacementMap.putAll(
                loadReplacementMap(
                        variantCharacterMapResource
                )
        );

        ComplianceTextNormalizer normalizer =
                new ComplianceTextNormalizer(
                        replacementMap
                );

        Set<String> canonicalKeywords =
                new LinkedHashSet<>();

        Set<String> pinyinKeywords =
                new LinkedHashSet<>();

        for (String rawSensitiveWord
                : rawSensitiveWords) {
            String canonicalKeyword =
                    normalizer.canonicalize(
                            rawSensitiveWord
                    );

            if (canonicalKeyword.isEmpty()) {
                continue;
            }

            canonicalKeywords.add(
                    canonicalKeyword
            );

            String pinyinKeyword =
                    normalizer.toPinyin(
                            canonicalKeyword
                    );

            /*
             * 拼音太短时不加入拼音 matcher，
             * 避免短英文、变量名和缩写大量误报。
             */
            if (pinyinKeyword.length()
                    >= minPinyinKeywordLength) {
                pinyinKeywords.add(
                        pinyinKeyword
                );
            }
        }

        SensitiveWordMatcher canonicalMatcher =
                new SensitiveWordMatcher(
                        canonicalKeywords
                );

        SensitiveWordMatcher pinyinMatcher =
                new SensitiveWordMatcher(
                        pinyinKeywords
                );

        /*
         * 所有对象构建成功后，一次性替换。
         *
         * 如果前面的加载或构建抛出异常，
         * 当前 runtime 不会被修改。
         */
        ComplianceRuntime newRuntime =
                new ComplianceRuntime(
                        normalizer,
                        canonicalMatcher,
                        pinyinMatcher
                );

        runtime = newRuntime;

        log.info(
                "内容合规匹配器加载完成："
                        + "rawCount={}, "
                        + "canonicalCount={}, "
                        + "pinyinCount={}",
                rawSensitiveWords.size(),
                canonicalKeywords.size(),
                pinyinKeywords.size()
        );
    }

    /**
     * 按 UTF-8 读取普通行配置。
     * <p>
     * 自动处理：
     * 1. UTF-8 BOM
     * 2. 空行
     * 3. 前后空格
     * 4. 以 # 开头的注释
     */
    private List<String> loadLines(Resource resource) {
        if (resource == null) {
            throw new IllegalStateException(
                    "内容合规配置资源未注入"
            );
        }

        try (BufferedReader reader =
                     new BufferedReader(
                             new InputStreamReader(
                                     resource.getInputStream(),
                                     StandardCharsets.UTF_8
                             )
                     )) {
            return reader.lines()
                    .map(this::normalizeResourceLine)
                    .filter(line -> !line.isEmpty())
                    .filter(line -> !line.startsWith("#"))
                    .toList();
        } catch (IOException exception) {
            throw new IllegalStateException(
                    "加载内容合规配置失败："
                            + resource.getDescription(),
                    exception
            );
        }
    }

    /**
     * 加载 key=value 格式的拆字、异体字映射。
     */
    private Map<String, String> loadReplacementMap(
            Resource resource
    ) {
        Map<String, String> replacements =
                new LinkedHashMap<>();

        for (String line : loadLines(resource)) {
            String[] parts = line.split("=", 2);

            if (parts.length != 2) {
                throw new IllegalStateException(
                        "内容合规映射格式错误："
                                + resource.getDescription()
                                + "，格式必须为 key=value"
                );
            }

            String source = parts[0].strip();
            String target = parts[1].strip();

            if (source.isEmpty()
                    || target.isEmpty()) {
                throw new IllegalStateException(
                        "内容合规映射不能为空："
                                + resource.getDescription()
                );
            }

            replacements.put(source, target);
        }

        return replacements;
    }

    /**
     * 清理资源文件单行内容。
     */
    private String normalizeResourceLine(
            String rawLine
    ) {
        if (rawLine == null) {
            return "";
        }

        String line = rawLine.strip();

        if (!line.isEmpty()
                && line.charAt(0) == UTF8_BOM) {
            line = line.substring(1).strip();
        }

        return line;
    }

    /**
     * 内容合规运行时不可变快照。
     * <p>
     * 仅供 ContentComplianceServiceImpl 内部使用。
     */
    private record ComplianceRuntime(
            ComplianceTextNormalizer normalizer,
            SensitiveWordMatcher canonicalMatcher,
            SensitiveWordMatcher pinyinMatcher
    ) {

        /**
         * 在 Spring 配置加载完成前提供安全空实现。
         */
        private static ComplianceRuntime empty() {
            ComplianceTextNormalizer normalizer =
                    new ComplianceTextNormalizer(
                            Map.of()
                    );

            return new ComplianceRuntime(
                    normalizer,
                    SensitiveWordMatcher.empty(),
                    SensitiveWordMatcher.empty()
            );
        }
    }
}