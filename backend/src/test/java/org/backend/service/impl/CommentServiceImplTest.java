package org.backend.service.impl;

import org.backend.dto.CommentCreateRequest;
import org.backend.entity.CurrentUser;
import org.backend.exception.BusinessException;
import org.backend.mapper.CommentMapper;
import org.backend.mapper.NoteMapper;
import org.backend.utils.UserContextHolder;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.cache.CacheManager;
import org.springframework.test.util.ReflectionTestUtils;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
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

    private CommentServiceImpl commentService;

    @BeforeEach
    void setUp() {
        commentService = new CommentServiceImpl();
        ReflectionTestUtils.setField(commentService, "commentMapper", commentMapper);
        ReflectionTestUtils.setField(commentService, "noteMapper", noteMapper);
        ReflectionTestUtils.setField(commentService, "cacheManager", cacheManager);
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

    private CommentCreateRequest buildRequest(Integer noteId, String content) {
        CommentCreateRequest request = new CommentCreateRequest();
        ReflectionTestUtils.setField(request, "noteId", noteId);
        ReflectionTestUtils.setField(request, "content", content);
        return request;
    }
}
