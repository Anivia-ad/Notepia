package org.backend.service.impl;

import org.backend.config.NoteBloomFilterProperties;
import org.backend.mapper.NoteMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.DefaultApplicationArguments;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class NoteBloomFilterServiceImplTest {

    private NoteMapper noteMapper;
    private NoteBloomFilterProperties properties;
    private NoteBloomFilterServiceImpl bloomFilterService;

    @BeforeEach
    void setUp() {
        noteMapper = mock(NoteMapper.class);
        properties = new NoteBloomFilterProperties();
        properties.setEnabled(true);
        properties.setExpectedInsertions(10_000L);
        properties.setFalsePositiveRate(0.001D);
        bloomFilterService = new NoteBloomFilterServiceImpl(noteMapper, properties);
    }

    @Test
    void shouldFailOpenBeforeInitializationAndWhenRebuildFails() throws Exception {
        assertTrue(bloomFilterService.mightContain(1));

        when(noteMapper.selectAllIds()).thenThrow(new RuntimeException("DB down"));
        bloomFilterService.run(new DefaultApplicationArguments());

        assertTrue(bloomFilterService.mightContain(1));
        assertTrue(bloomFilterService.mightContain(999_999));
    }

    @Test
    void shouldPreloadExistingIdsAndRejectAbsentIds() throws Exception {
        when(noteMapper.selectAllIds()).thenReturn(List.of(1, 2, 36));
        bloomFilterService.run(new DefaultApplicationArguments());

        assertTrue(bloomFilterService.mightContain(1));
        assertTrue(bloomFilterService.mightContain(2));
        assertTrue(bloomFilterService.mightContain(36));

        assertFalse(bloomFilterService.mightContain(null));
        assertFalse(bloomFilterService.mightContain(0));
        assertFalse(bloomFilterService.mightContain(-5));

        int blocked = 0;
        for (int id = 100_000; id < 100_200; id++) {
            if (!bloomFilterService.mightContain(id)) {
                blocked++;
            }
        }
        assertTrue(blocked >= 195, "布隆过滤器应拦截绝大多数不存在的 noteId，实际拦截数：" + blocked);
    }

    @Test
    void shouldAllowNewlyAddedNoteIdImmediately() {
        when(noteMapper.selectAllIds()).thenReturn(List.of(1, 2));
        bloomFilterService.rebuild();

        assertFalse(bloomFilterService.mightContain(37));

        bloomFilterService.add(37);
        assertTrue(bloomFilterService.mightContain(37));
    }

    @Test
    void shouldAlwaysAllowWhenDisabled() {
        properties.setEnabled(false);
        assertTrue(bloomFilterService.mightContain(999_999));
    }

    @Test
    void scheduledRebuildShouldSkipWhenDisabled() {
        properties.setEnabled(false);
        bloomFilterService.scheduledRebuild();
        verify(noteMapper, never()).selectAllIds();
    }

    @Test
    void scheduledRebuildShouldCleanDeletedNoteIds() {
        when(noteMapper.selectAllIds()).thenReturn(List.of(1, 2, 36));
        bloomFilterService.rebuild();
        assertTrue(bloomFilterService.mightContain(36));

        when(noteMapper.selectAllIds()).thenReturn(List.of(1, 2));
        bloomFilterService.scheduledRebuild();

        assertTrue(bloomFilterService.mightContain(1));
        assertFalse(bloomFilterService.mightContain(36));
    }

    @Test
    void scheduledRebuildShouldKeepPreviousFilterWhenDatabaseFails() {
        when(noteMapper.selectAllIds()).thenReturn(List.of(1, 2));
        bloomFilterService.rebuild();

        when(noteMapper.selectAllIds()).thenThrow(new RuntimeException("DB timeout"));
        bloomFilterService.scheduledRebuild();

        assertTrue(bloomFilterService.mightContain(1));
        assertFalse(bloomFilterService.mightContain(999_999));
    }

    @Test
    void scheduledRebuildShouldRecoverAfterStartupFailure() throws Exception {
        when(noteMapper.selectAllIds())
                .thenThrow(new RuntimeException("DB down"))
                .thenReturn(List.of(1, 2));
        bloomFilterService.run(new DefaultApplicationArguments());
        assertTrue(bloomFilterService.mightContain(999_999));

        bloomFilterService.scheduledRebuild();

        assertTrue(bloomFilterService.mightContain(1));
        assertFalse(bloomFilterService.mightContain(999_999));
    }
}
