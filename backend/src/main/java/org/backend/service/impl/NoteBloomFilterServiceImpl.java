package org.backend.service.impl;

import com.google.common.hash.BloomFilter;
import com.google.common.hash.Funnels;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.backend.config.NoteBloomFilterProperties;
import org.backend.mapper.NoteMapper;
import org.backend.service.NoteBloomFilterService;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.util.List;

/**
 * 基于 Google Guava 的进程内笔记 ID 布隆过滤器实现。
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class NoteBloomFilterServiceImpl implements NoteBloomFilterService, ApplicationRunner {

    private final NoteMapper noteMapper;
    private final NoteBloomFilterProperties properties;
    private BloomFilter<Integer> bloomFilter;
    private boolean initialized = false;


    @Override
    public void run(ApplicationArguments args) throws Exception {
        if (!properties.isEnabled()) {
            log.info("笔记 ID 布隆过滤器已通过配置禁用，跳过启动预热");
            return;
        }
        try {
            rebuild();
        } catch (Exception e) {
            log.warn("启动预热 NoteID 布隆过滤器失败，自动降级为放行模式", e);
        }
    }

    @Scheduled(cron = "${notepia.bloom.note.rebuild-cron:0 0 4 * * ?}")
    public void scheduledRebuild() {
        if (!properties.isEnabled()) {
            return;
        }
        try {
            rebuild();
        } catch (Exception e) {
            log.warn("定时重建 NoteID 布隆过滤器失败，继续沿用当前过滤器状态", e);
        }
    }

    @Override
    public synchronized void add(Integer noteId) {
        if (!properties.isEnabled() || noteId == null || noteId < 1) {
            return;
        }
        BloomFilter<Integer> current = this.bloomFilter;
        if (current != null) {
            current.put(noteId);
        }
    }

    @Override
    public synchronized boolean mightContain(Integer noteId) {
        if (!properties.isEnabled()) {
            return true;
        }
        if (noteId == null || noteId < 1) {
            return false;
        }
        BloomFilter<Integer> current = this.bloomFilter;
        if (!initialized || current == null) {
            return true;
        }
        return current.mightContain(noteId);
    }

    @Override
    public synchronized void rebuild() {
        List<Integer> existingIds = noteMapper.selectAllIds();
        int count = existingIds == null ? 0 : existingIds.size();
        long expectedInsertions = Math.max(properties.getExpectedInsertions(), count * 2L);
        BloomFilter<Integer> nextFilter = BloomFilter.create(
                Funnels.integerFunnel(),
                expectedInsertions,
                properties.getFalsePositiveRate()
        );

        if (existingIds != null) {
            for (Integer id : existingIds) {
                if (id != null && id > 0) {
                    nextFilter.put(id);
                }
            }
        }

        this.bloomFilter = nextFilter;
        this.initialized = true;
        log.info("笔记 ID 布隆过滤器预热完成：已加载 {} 条存量笔记 ID（expectedInsertions={}, fpp={}）",
                count, expectedInsertions, properties.getFalsePositiveRate());
    }

}
