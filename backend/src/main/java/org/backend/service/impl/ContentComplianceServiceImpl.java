package org.backend.service.impl;

import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.backend.config.ContentComplianceProperties;
import org.backend.enums.ComplianceMatchType;
import org.backend.enums.ComplianceRiskLevel;
import org.backend.exception.BusinessException;
import org.backend.service.ContentComplianceService;
import org.backend.utils.ComplianceTextNormalizer;
import org.backend.utils.SensitiveWordMatcher;
import org.backend.vo.ComplianceDetectionResult;
import org.backend.vo.ContentComplianceRuntimeStatusVO;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Service;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.CharsetDecoder;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.*;
import java.util.concurrent.atomic.AtomicLong;

import static org.backend.constant.MessageConstant.CONTENT_CONTAINS_SENSITIVE_WORDS;

@Slf4j
@Service
@RequiredArgsConstructor
public class ContentComplianceServiceImpl
        implements ContentComplianceService {

    private static final char UTF8_BOM = '\uFEFF';

    private final ContentComplianceProperties properties;

    /**
     * 当前正在使用的完整运行时快照。
     * <p>
     * reload 时先完整构建新快照，最后再替换引用，
     * 防止请求线程读到新旧 matcher 混合状态。
     */
    private volatile ComplianceRuntime runtime =
            ComplianceRuntime.empty();

    private final AtomicLong reloadFailureCount =
            new AtomicLong();

    private volatile LocalDateTime lastReloadFailureAt;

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

    @Override
    public ContentComplianceRuntimeStatusVO getRuntimeStatus() {
        ComplianceRuntime currentRuntime = runtime;
        return new ContentComplianceRuntimeStatusVO(
                currentRuntime.version(),
                currentRuntime.loadedAt(),
                currentRuntime.rawKeywordCount(),
                currentRuntime.canonicalKeywordCount(),
                currentRuntime.pinyinKeywordCount(),
                currentRuntime.reloadSuccessCount(),
                reloadFailureCount.get(),
                lastReloadFailureAt
        );
    }

    /**
     * 重新加载词库和映射配置。
     * <p>
     * 当前只在应用启动时调用。
     * 后续 Story 8.2 可以由管理员重载接口调用，
     * 但不能直接对公网开放。
     */
    @Override
    public synchronized void reload() {
        try {
            reloadRuntime();
        } catch (RuntimeException exception) {
            reloadFailureCount.incrementAndGet();
            lastReloadFailureAt = LocalDateTime.now();
            log.warn(
                    "内容合规配置重载失败：exceptionType={}",
                    exception.getClass().getSimpleName()
            );
            throw exception;
        }
    }

    private void reloadRuntime() {
        List<String> rawSensitiveWords =
                loadLines(
                        properties.getSensitiveWordsLocation()
                );

        if (rawSensitiveWords.isEmpty()) {
            throw new IllegalStateException(
                    "内容合规敏感词表为空，拒绝发布空匹配器"
            );
        }

        Map<String, String> replacementMap =
                new LinkedHashMap<>();

        mergeReplacementMap(
                replacementMap,
                loadReplacementMap(
                        properties.getSplitCharacterMapLocation()
                )
        );

        mergeReplacementMap(
                replacementMap,
                loadReplacementMap(
                        properties.getVariantCharacterMapLocation()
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

        int minPinyinKeywordLength =
                properties.getMinPinyinKeywordLength();

        for (String rawSensitiveWord
                : rawSensitiveWords) {
            String canonicalKeyword =
                    normalizer.canonicalize(
                            rawSensitiveWord
                    );

            if (canonicalKeyword.isEmpty()) {
                continue;
            }

            canonicalKeywords.add(canonicalKeyword);

            String pinyinKeyword =
                    normalizer.toPinyin(
                            canonicalKeyword
                    );

            if (pinyinKeyword.length()
                    >= minPinyinKeywordLength) {
                pinyinKeywords.add(pinyinKeyword);
            }
        }

        if (canonicalKeywords.isEmpty()) {
            throw new IllegalStateException(
                    "内容合规敏感词表规范化后为空，拒绝发布空匹配器"
            );
        }

        if (pinyinKeywords.isEmpty()) {
            log.warn(
                    "内容合规拼音词表为空，"
                            + "拼音通道将无法匹配任何内容，"
                            + "请检查 minPinyinKeywordLength={} 是否过大",
                    minPinyinKeywordLength
            );
        }

        ComplianceRuntime newRuntime =
                new ComplianceRuntime(
                        normalizer,
                        new SensitiveWordMatcher(
                                canonicalKeywords
                        ),
                        new SensitiveWordMatcher(
                                pinyinKeywords
                        ),
                        runtime.version() + 1,
                        LocalDateTime.now(),
                        rawSensitiveWords.size(),
                        canonicalKeywords.size(),
                        pinyinKeywords.size(),
                        runtime.reloadSuccessCount() + 1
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
     * 按严格 UTF-8 读取普通行配置。
     * <p>
     * 自动处理：
     * 1. UTF-8 BOM
     * 2. 空行
     * 3. 前后空格
     * 4. 以 # 开头的注释
     * <p>
     * 遇到非法 UTF-8 字节序列时抛出异常，而非静默替换，
     * 防止词库内容被篡改而无法感知。
     */
    private List<String> loadLines(Resource resource) {
        if (resource == null) {
            throw new IllegalStateException(
                    "内容合规配置资源未注入"
            );
        }

        CharsetDecoder strictDecoder =
                StandardCharsets.UTF_8
                        .newDecoder()
                        .onMalformedInput(CodingErrorAction.REPORT)
                        .onUnmappableCharacter(CodingErrorAction.REPORT);

        try (BufferedReader reader =
                     new BufferedReader(
                             new InputStreamReader(
                                     resource.getInputStream(),
                                     strictDecoder
                             )
                     )) {
            List<String> lines = new ArrayList<>();
            String rawLine;

            while ((rawLine = reader.readLine()) != null) {
                String line = normalizeResourceLine(rawLine);
                if (!line.isEmpty()
                        && !line.startsWith("#")) {
                    lines.add(line);
                }
            }

            return List.copyOf(lines);
        } catch (IOException exception) {
            throw new IllegalStateException(
                    "加载内容合规配置失败"
            );
        }
    }

    /**
     * 加载 key=value 格式的拆字、异体字映射。
     * <p>
     * key/value 在存入规则表前完成软噪声剥离，
     * 防止配置文件中意外空白导致规则失效。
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
                        "内容合规映射格式错误，格式必须为 key=value"
                );
            }

            String source = normalizeMapToken(parts[0]);
            String target = normalizeMapToken(parts[1]);

            if (source.isEmpty()
                    || target.isEmpty()) {
                throw new IllegalStateException(
                        "内容合规映射不能为空"
                );
            }

            String existing = replacements.putIfAbsent(
                    source,
                    target
            );

            if (existing != null
                    && !existing.equals(target)) {
                throw new IllegalStateException(
                        "内容合规映射存在冲突"
                );
            }
        }

        return replacements;
    }

    private void mergeReplacementMap(
            Map<String, String> target,
            Map<String, String> incoming
    ) {
        for (Map.Entry<String, String> entry
                : incoming.entrySet()) {
            String existing = target.putIfAbsent(
                    entry.getKey(),
                    entry.getValue()
            );

            if (existing != null
                    && !existing.equals(entry.getValue())) {
                throw new IllegalStateException(
                        "内容合规映射存在冲突"
                );
            }
        }
    }

    /**
     * 剥离映射 token 中的软噪声字符（空格、标点等），
     * 使配置中的 "木 仓" 与文本中的 "木仓" 一致匹配。
     */
    private String normalizeMapToken(String raw) {
        return ComplianceTextNormalizer.canonicalizeRuleToken(raw);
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
            SensitiveWordMatcher pinyinMatcher,
            long version,
            LocalDateTime loadedAt,
            int rawKeywordCount,
            int canonicalKeywordCount,
            int pinyinKeywordCount,
            long reloadSuccessCount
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
                    SensitiveWordMatcher.empty(),
                    0,
                    null,
                    0,
                    0,
                    0,
                    0
            );
        }
    }
}
