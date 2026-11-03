package org.backend.service.impl;

import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import org.backend.config.ContentComplianceProperties;
import org.backend.exception.BusinessException;
import org.backend.vo.ComplianceDetectionResult;
import org.backend.vo.ContentComplianceRuntimeStatusVO;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.core.io.ByteArrayResource;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.*;

class ContentComplianceServiceImplTest {

    @Test
    void initializeShouldRejectCanonicalEmptyKeywordTable() {
        ContentComplianceProperties properties = properties("!!!\r\n");
        ContentComplianceServiceImpl service =
                new ContentComplianceServiceImpl(properties);

        assertThrows(IllegalStateException.class, service::initialize);
    }

    @Test
    void failedReloadShouldKeepPreviousRuntime() {
        ContentComplianceProperties properties = properties("论文代写\r\n");
        ContentComplianceServiceImpl service =
                new ContentComplianceServiceImpl(properties);
        service.initialize();
        ContentComplianceRuntimeStatusVO previousStatus =
                service.getRuntimeStatus();

        String resourceDetails =
                "file:D:/config/sensitive-words.txt";
        properties.setSensitiveWordsLocation(resource(
                "!!!\r\n",
                resourceDetails
        ));

        Logger logger = (Logger) LoggerFactory.getLogger(
                ContentComplianceServiceImpl.class
        );
        ListAppender<ILoggingEvent> appender = new ListAppender<>();
        appender.start();
        logger.addAppender(appender);

        try {
            assertThrows(IllegalStateException.class, service::reload);
            assertThrows(IllegalStateException.class, service::reload);
        } finally {
            logger.detachAppender(appender);
            appender.stop();
        }

        ComplianceDetectionResult result = service.detect("论&#25991;代写");
        assertTrue(result.shouldReject());
        ContentComplianceRuntimeStatusVO currentStatus =
                service.getRuntimeStatus();
        assertEquals(previousStatus.version(), currentStatus.version());
        assertEquals(previousStatus.loadedAt(), currentStatus.loadedAt());
        assertEquals(1L, currentStatus.reloadSuccessCount());
        assertEquals(2L, currentStatus.reloadFailureCount());
        assertNotNull(currentStatus.lastReloadFailureAt());

        String failureLogs = appender.list.stream()
                .map(ILoggingEvent::getFormattedMessage)
                .filter(message -> message.contains("重载失败"))
                .reduce("", (left, right) -> left + right);
        assertFalse(failureLogs.isBlank());
        assertFalse(failureLogs.contains("sensitive-words"));
        assertFalse(failureLogs.contains(".txt"));
        assertFalse(failureLogs.contains("D:/config"));
    }

    @Test
    void successfulReloadShouldPublishNewRuntimeStatus() {
        ContentComplianceProperties properties = properties(
                "论文代写\r\n木仓\r\n"
        );
        ContentComplianceServiceImpl service =
                new ContentComplianceServiceImpl(properties);

        service.initialize();
        ContentComplianceRuntimeStatusVO firstStatus =
                service.getRuntimeStatus();

        properties.setSensitiveWordsLocation(resource(
                "论文代写\r\n木仓\r\n考试答案\r\n",
                "updated-sensitive-words"
        ));
        service.reload();
        ContentComplianceRuntimeStatusVO secondStatus =
                service.getRuntimeStatus();

        assertEquals(1L, firstStatus.version());
        assertEquals(2L, secondStatus.version());
        assertEquals(2, firstStatus.rawKeywordCount());
        assertEquals(3, secondStatus.rawKeywordCount());
        assertEquals(1L, firstStatus.reloadSuccessCount());
        assertEquals(2L, secondStatus.reloadSuccessCount());
        assertEquals(0L, secondStatus.reloadFailureCount());
        assertNull(secondStatus.lastReloadFailureAt());
        assertFalse(secondStatus.loadedAt()
                .isBefore(firstStatus.loadedAt()));
    }

    @Test
    void reloadShouldKeepOldRuntimeUntilNewRuntimeIsComplete()
            throws Exception {
        ContentComplianceProperties properties = properties(
                "旧规则\r\n"
        );
        ContentComplianceServiceImpl service =
                new ContentComplianceServiceImpl(properties);
        service.initialize();

        CountDownLatch loadStarted = new CountDownLatch(1);
        CountDownLatch allowLoadToContinue = new CountDownLatch(1);
        properties.setSensitiveWordsLocation(blockingResource(
                "新规则\r\n",
                loadStarted,
                allowLoadToContinue
        ));

        ExecutorService executor = Executors.newSingleThreadExecutor();
        try {
            Future<?> reloadFuture = executor.submit(service::reload);

            assertTrue(loadStarted.await(5, TimeUnit.SECONDS));
            assertEquals(1L, service.getRuntimeStatus().version());
            assertTrue(service.detect("旧规则").shouldReject());
            assertFalse(service.detect("新规则").hit());

            allowLoadToContinue.countDown();
            reloadFuture.get(5, TimeUnit.SECONDS);

            assertFalse(service.detect("旧规则").hit());
            assertTrue(service.detect("新规则").shouldReject());
            assertEquals(2L, service.getRuntimeStatus().version());
        } finally {
            allowLoadToContinue.countDown();
            executor.shutdownNow();
        }
    }

    @Test
    void validateShouldRejectCanonicalHitAndAllowSafeText() {
        ContentComplianceServiceImpl service =
                new ContentComplianceServiceImpl(properties("论文代写\r\n"));
        service.initialize();

        BusinessException exception = assertThrows(
                BusinessException.class,
                () -> service.validate("论&#25991;代写")
        );
        assertEquals("内容包含敏感词，请修改后再提交", exception.getMessage());
        assertTrue(service.detect(
                "[论](https://a.example)[文](https://b.example)代写"
        ).shouldReject());
        assertDoesNotThrow(() -> service.validate("正常课程笔记"));
        assertFalse(service.detect("正常课程笔记").hit());
    }

    @Test
    void initializeShouldRejectConflictingReplacementKeys() {
        ContentComplianceProperties properties = properties("枪\r\n");
        properties.setSplitCharacterMapLocation(resource("木仓=枪\r\n", "split"));
        properties.setVariantCharacterMapLocation(resource("木仓=木仓\r\n", "variant"));

        ContentComplianceServiceImpl service =
                new ContentComplianceServiceImpl(properties);

        assertThrows(IllegalStateException.class, service::initialize);
    }

    @Test
    void malformedUtf8ReloadShouldKeepPreviousRuntimeAndHideResourceDetails() {
        ContentComplianceProperties properties = properties("论文代写\r\n");
        ContentComplianceServiceImpl service =
                new ContentComplianceServiceImpl(properties);
        service.initialize();
        ContentComplianceRuntimeStatusVO previousStatus = service.getRuntimeStatus();

        properties.setSensitiveWordsLocation(rawResource(
                new byte[]{(byte) 0xC3, (byte) 0x28},
                "file:D:/secret/sensitive-words.txt"
        ));

        IllegalStateException exception = assertThrows(
                IllegalStateException.class,
                service::reload
        );

        ContentComplianceRuntimeStatusVO currentStatus = service.getRuntimeStatus();
        assertEquals("加载内容合规配置失败", exception.getMessage());
        assertFalse(exception.getMessage().contains("D:/secret"));
        assertEquals(previousStatus.version(), currentStatus.version());
        assertEquals(previousStatus.loadedAt(), currentStatus.loadedAt());
        assertTrue(service.detect("论文代写").shouldReject());
    }

    @Test
    void replacementMapShouldNormalizeFullWidthUppercaseAndTraditionalTokens() {
        ContentComplianceProperties properties = properties("abc论文\r\n");
        properties.setSplitCharacterMapLocation(resource(
                "ＡＢＣ論 文=abc论文\r\n",
                "split"
        ));

        ContentComplianceServiceImpl service =
                new ContentComplianceServiceImpl(properties);
        service.initialize();

        assertTrue(service.detect("ＡＢＣ論 文").shouldReject());
    }

    private ContentComplianceProperties properties(String sensitiveWords) {
        ContentComplianceProperties properties = new ContentComplianceProperties();
        properties.setSensitiveWordsLocation(resource(sensitiveWords, "sensitive-words"));
        properties.setSplitCharacterMapLocation(resource("", "split"));
        properties.setVariantCharacterMapLocation(resource("", "variant"));
        return properties;
    }

    private ByteArrayResource resource(String text, String description) {
        return rawResource(text.getBytes(StandardCharsets.UTF_8), description);
    }

    private ByteArrayResource rawResource(byte[] content, String description) {
        return new ByteArrayResource(content) {
            @Override
            public String getDescription() {
                return description;
            }
        };
    }

    private ByteArrayResource blockingResource(
            String text,
            CountDownLatch loadStarted,
            CountDownLatch allowLoadToContinue
    ) {
        return new ByteArrayResource(
                text.getBytes(StandardCharsets.UTF_8)
        ) {
            @Override
            public InputStream getInputStream() throws IOException {
                loadStarted.countDown();
                try {
                    if (!allowLoadToContinue.await(
                            5,
                            TimeUnit.SECONDS
                    )) {
                        throw new IOException("等待测试闸门超时");
                    }
                } catch (InterruptedException exception) {
                    Thread.currentThread().interrupt();
                    throw new IOException(
                            "等待测试闸门被中断",
                            exception
                    );
                }
                return super.getInputStream();
            }

            @Override
            public String getDescription() {
                return "blocking-sensitive-words";
            }
        };
    }
}
