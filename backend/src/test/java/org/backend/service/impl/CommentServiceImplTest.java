package org.backend.service.impl;

import org.backend.dto.CommentCreateRequest;
import org.backend.entity.CurrentUser;
import org.backend.exception.BusinessException;
import org.backend.mapper.CommentMapper;
import org.backend.mapper.NoteMapper;
import org.backend.service.ContentComplianceService;
import org.backend.service.NoteBloomFilterService;
import org.backend.vo.CommentItemVO;
import org.backend.utils.UserContextHolder;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.cache.CacheManager;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Story 4.2：发表评论。
 *
 * 覆盖 CommentServiceImpl.create 的拒绝路径：
 * 1. 未登录抛 "未登录"
 * 2. noteId 非法抛 "笔记不存在"（validatePositiveId 分支）
 * 3. 笔记不存在（mapper 查不到作者）抛 "笔记不存在"
 *
 * UserContextHolder 是 ThreadLocal，每条 test 前后清理。
 */
class CommentServiceImplTest {

    private final CommentMapper commentMapper = mock(CommentMapper.class);
    private final NoteMapper noteMapper = mock(NoteMapper.class);
    private final CacheManager cacheManager = mock(CacheManager.class);
    private final ContentComplianceService contentComplianceService =
            mock(ContentComplianceService.class);
    private final NoteBloomFilterService noteBloomFilterService = mock(NoteBloomFilterService.class);
    private final NoteCacheService noteCacheService = mock(NoteCacheService.class);

    private CommentServiceImpl commentService;

    @BeforeEach
    void setUp() {
        commentService = new CommentServiceImpl();
        ReflectionTestUtils.setField(commentService, "commentMapper", commentMapper);
        ReflectionTestUtils.setField(commentService, "noteMapper", noteMapper);
        ReflectionTestUtils.setField(commentService, "cacheManager", cacheManager);
        ReflectionTestUtils.setField(commentService, "contentComplianceService", contentComplianceService);
        ReflectionTestUtils.setField(commentService, "noteBloomFilterService", noteBloomFilterService);
        ReflectionTestUtils.setField(commentService, "noteCacheService", noteCacheService);
        UserContextHolder.clear();
    }

    @AfterEach
    void tearDown() {
        UserContextHolder.clear();
    }

    @Test
    void createShouldRejectWhenNotLoggedIn() {
        CommentCreateRequest request = buildRequest(1, "内容");

        BusinessException ex = assertThrows(BusinessException.class,
                () -> commentService.create(request));
        assertEquals("未登录", ex.getMessage());
        verify(commentMapper, never()).insert(org.mockito.ArgumentMatchers.any());
    }

    @Test
    void createShouldRejectWhenNoteIdInvalid() {
        UserContextHolder.set(new CurrentUser(7, 0));
        CommentCreateRequest request = buildRequest(0, "内容");

        BusinessException ex = assertThrows(BusinessException.class,
                () -> commentService.create(request));
        assertEquals("笔记不存在", ex.getMessage());
        verify(commentMapper, never()).insert(org.mockito.ArgumentMatchers.any());
    }

    @Test
    void createShouldRejectWhenNoteNotFound() {
        UserContextHolder.set(new CurrentUser(7, 0));
        when(noteMapper.selectUserIdById(99)).thenReturn(null);
        CommentCreateRequest request = buildRequest(99, "内容");

        BusinessException ex = assertThrows(BusinessException.class,
                () -> commentService.create(request));
        assertEquals("笔记不存在", ex.getMessage());
        verify(commentMapper, never()).insert(org.mockito.ArgumentMatchers.any());
    }

    @Test
    void createShouldRejectSensitiveContentBeforeInsert() {
        UserContextHolder.set(new CurrentUser(7, 0));
        when(noteMapper.selectUserIdById(1)).thenReturn(9);
        doThrow(new BusinessException("内容包含敏感词，请修改后再提交"))
                .when(contentComplianceService).validate("敏感评论");

        BusinessException ex = assertThrows(
                BusinessException.class,
                () -> commentService.create(buildRequest(1, "敏感评论"))
        );

        assertEquals("内容包含敏感词，请修改后再提交", ex.getMessage());
        verify(contentComplianceService).validate("敏感评论");
        verify(commentMapper, never()).insert(any());
    }

    @Test
    void createShouldWriteSafeContent() {
        UserContextHolder.set(new CurrentUser(7, 0));
        when(noteMapper.selectUserIdById(1)).thenReturn(9);
        doAnswer(invocation -> {
            org.backend.entity.Comment comment = invocation.getArgument(0);
            comment.setId(11);
            return 1;
        }).when(commentMapper).insert(any());
        CommentItemVO created = new CommentItemVO();
        created.setId(11);
        when(commentMapper.selectItemById(11)).thenReturn(created);

        CommentItemVO result = commentService.create(buildRequest(1, "安全评论"));

        assertEquals(11, result.getId());
        verify(contentComplianceService).validate("安全评论");
        verify(commentMapper).insert(any());
    }

    @Test
    void listByNoteIdShouldRejectInvalidIdBeforeBloomAndCache() {
        BusinessException ex = assertThrows(BusinessException.class,
                () -> commentService.listByNoteId(0));
        assertEquals("笔记不存在", ex.getMessage());
        verify(noteBloomFilterService, never()).mightContain(any());
        verify(noteCacheService, never()).listCommentsByNoteId(any());
    }

    @Test
    void listByNoteIdShouldBlockWhenBloomFilterReturnsFalse() {
        when(noteBloomFilterService.mightContain(999_999)).thenReturn(false);

        BusinessException ex = assertThrows(BusinessException.class,
                () -> commentService.listByNoteId(999_999));
        assertEquals("笔记不存在", ex.getMessage());
        verify(noteBloomFilterService).mightContain(999_999);
        verify(noteCacheService, never()).listCommentsByNoteId(any());
        verify(noteMapper, never()).selectUserIdById(any());
        verify(commentMapper, never()).selectByNoteId(any());
    }

    @Test
    void listByNoteIdShouldDelegateToCacheServiceWhenBloomFilterPasses() {
        CommentItemVO item = new CommentItemVO();
        item.setId(5);
        when(noteBloomFilterService.mightContain(1)).thenReturn(true);
        when(noteCacheService.listCommentsByNoteId(1)).thenReturn(List.of(item));

        List<CommentItemVO> result = commentService.listByNoteId(1);

        assertEquals(1, result.size());
        assertEquals(5, result.get(0).getId());
        verify(noteBloomFilterService).mightContain(1);
        verify(noteCacheService).listCommentsByNoteId(1);
    }

    private CommentCreateRequest buildRequest(Integer noteId, String content) {
        CommentCreateRequest request = new CommentCreateRequest();
        ReflectionTestUtils.setField(request, "noteId", noteId);
        ReflectionTestUtils.setField(request, "content", content);
        return request;
    }
}
