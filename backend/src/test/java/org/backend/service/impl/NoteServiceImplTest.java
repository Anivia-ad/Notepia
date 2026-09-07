package org.backend.service.impl;

import org.backend.dto.NoteCreateRequest;
import org.backend.dto.NoteUpdateRequest;
import org.backend.entity.CurrentUser;
import org.backend.exception.BusinessException;
import org.backend.mapper.AiChatMessageMapper;
import org.backend.mapper.AiChatSessionMapper;
import org.backend.mapper.CommentMapper;
import org.backend.mapper.CourseMapper;
import org.backend.mapper.NoteMapper;
import org.backend.service.ContentComplianceService;
import org.backend.utils.UserContextHolder;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.inOrder;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import org.mockito.InOrder;

/**
 * NoteServiceImpl 归属校验核心断言（Story 3.2 / 3.3 安全性的命脉）：
 * 1. update / delete 在未登录时抛 "未登录"
 * 2. update / delete 在笔记不存在时抛 "笔记不存在"
 * 3. update / delete 在非作者操作时抛 "无权限"
 *
 * 用 ReflectionTestUtils 直接注 mock 而不是 @InjectMocks，保持与项目其它测试类一致风格。
 * UserContextHolder 是 ThreadLocal，每条 test 前后清理。
 */
class NoteServiceImplTest {

    private final NoteMapper noteMapper = mock(NoteMapper.class);
    private final CourseMapper courseMapper = mock(CourseMapper.class);
    private final CommentMapper commentMapper = mock(CommentMapper.class);
    private final AiChatMessageMapper aiChatMessageMapper = mock(AiChatMessageMapper.class);
    private final AiChatSessionMapper aiChatSessionMapper = mock(AiChatSessionMapper.class);
    private final NoteCacheService noteCacheService = mock(NoteCacheService.class);
    private final ContentComplianceService contentComplianceService =
            mock(ContentComplianceService.class);

    private NoteServiceImpl noteService;

    @BeforeEach
    void setUp() {
        noteService = new NoteServiceImpl();
        ReflectionTestUtils.setField(noteService, "noteMapper", noteMapper);
        ReflectionTestUtils.setField(noteService, "courseMapper", courseMapper);
        ReflectionTestUtils.setField(noteService, "commentMapper", commentMapper);
        ReflectionTestUtils.setField(noteService, "aiChatMessageMapper", aiChatMessageMapper);
        ReflectionTestUtils.setField(noteService, "aiChatSessionMapper", aiChatSessionMapper);
        ReflectionTestUtils.setField(noteService, "noteCacheService", noteCacheService);
        ReflectionTestUtils.setField(noteService, "contentComplianceService", contentComplianceService);
        UserContextHolder.clear();
    }

    @AfterEach
    void tearDown() {
        UserContextHolder.clear();
    }

    // ────────── delete ──────────

    @Test
    void deleteShouldRejectWhenNotLoggedIn() {
        BusinessException ex = assertThrows(BusinessException.class,
                () -> noteService.delete(1));
        assertEquals("未登录", ex.getMessage());
        verify(noteMapper, never()).deleteById(1);
    }

    @Test
    void deleteShouldRejectWhenNoteNotFound() {
        UserContextHolder.set(new CurrentUser(7, 0));
        when(noteMapper.selectUserIdById(99)).thenReturn(null);

        BusinessException ex = assertThrows(BusinessException.class,
                () -> noteService.delete(99));
        assertEquals("笔记不存在", ex.getMessage());
        verify(noteMapper, never()).deleteById(99);
    }

    @Test
    void deleteShouldRejectWhenCallerIsNotOwner() {
        UserContextHolder.set(new CurrentUser(7, 0));
        when(noteMapper.selectUserIdById(42)).thenReturn(99); // 作者是 99，调用者是 7

        BusinessException ex = assertThrows(BusinessException.class,
                () -> noteService.delete(42));
        assertEquals("无权限删除该笔记", ex.getMessage());
        verify(noteMapper, never()).deleteById(42);
    }

    @Test
    void deleteShouldRemoveOwnedNoteAfterRelations() {
        UserContextHolder.set(new CurrentUser(7, 0));
        when(noteMapper.selectUserIdById(42)).thenReturn(7);
        when(noteMapper.deleteById(42)).thenReturn(1);

        noteService.delete(42);

        InOrder inOrder = inOrder(aiChatMessageMapper, aiChatSessionMapper, commentMapper, noteMapper);
        inOrder.verify(aiChatMessageMapper).deleteByNoteId(42);
        inOrder.verify(aiChatSessionMapper).deleteByNoteId(42);
        inOrder.verify(commentMapper).deleteByNoteId(42);
        inOrder.verify(noteMapper).deleteById(42);
    }

    // ────────── update ──────────

    @Test
    void createShouldRejectSensitiveContentBeforeInsert() {
        UserContextHolder.set(new CurrentUser(7, 0));
        when(courseMapper.countById(1)).thenReturn(1);
        doThrow(new BusinessException("内容包含敏感词，请修改后再提交"))
                .when(contentComplianceService).validate("敏感正文");

        BusinessException ex = assertThrows(
                BusinessException.class,
                () -> noteService.create(createRequest("安全标题", "敏感正文"))
        );

        assertEquals("内容包含敏感词，请修改后再提交", ex.getMessage());
        verify(contentComplianceService).validate("安全标题");
        verify(contentComplianceService).validate("敏感正文");
        verify(noteMapper, never()).insert(any());
    }

    @Test
    void updateShouldRejectWhenNotLoggedIn() {
        BusinessException ex = assertThrows(BusinessException.class,
                () -> noteService.update(1, validRequest()));
        assertEquals("未登录", ex.getMessage());
    }

    @Test
    void updateShouldRejectWhenNoteNotFound() {
        UserContextHolder.set(new CurrentUser(7, 0));
        when(noteMapper.selectUserIdById(99)).thenReturn(null);

        BusinessException ex = assertThrows(BusinessException.class,
                () -> noteService.update(99, validRequest()));
        assertEquals("笔记不存在", ex.getMessage());
    }

    @Test
    void updateShouldRejectWhenCallerIsNotOwner() {
        UserContextHolder.set(new CurrentUser(7, 0));
        when(noteMapper.selectUserIdById(42)).thenReturn(99);

        BusinessException ex = assertThrows(BusinessException.class,
                () -> noteService.update(42, validRequest()));
        assertEquals("无权限编辑该笔记", ex.getMessage());
    }

    @Test
    void updateShouldRejectSensitiveContentBeforeUpdate() {
        UserContextHolder.set(new CurrentUser(7, 0));
        when(noteMapper.selectUserIdById(42)).thenReturn(7);
        when(courseMapper.countById(1)).thenReturn(1);
        doThrow(new BusinessException("内容包含敏感词，请修改后再提交"))
                .when(contentComplianceService).validate("敏感正文");

        NoteUpdateRequest request = validRequest();
        request.setContent("敏感正文");

        assertThrows(BusinessException.class, () -> noteService.update(42, request));
        verify(contentComplianceService).validate("测试标题");
        verify(contentComplianceService).validate("敏感正文");
        verify(noteMapper, never()).update(any());
    }

    @Test
    void updateShouldWriteSafeContent() {
        UserContextHolder.set(new CurrentUser(7, 0));
        when(noteMapper.selectUserIdById(42)).thenReturn(7);
        when(courseMapper.countById(1)).thenReturn(1);
        when(noteMapper.update(any())).thenReturn(1);

        noteService.update(42, validRequest());

        verify(contentComplianceService).validate("测试标题");
        verify(contentComplianceService).validate("测试正文");
        verify(noteMapper).update(any());
    }

    private NoteCreateRequest createRequest(String title, String content) {
        NoteCreateRequest request = new NoteCreateRequest();
        request.setTitle(title);
        request.setContent(content);
        request.setCourseId(1);
        return request;
    }

    private NoteUpdateRequest validRequest() {
        NoteUpdateRequest request = new NoteUpdateRequest();
        request.setTitle("测试标题");
        request.setContent("测试正文");
        request.setCourseId(1);
        return request;
    }
}
