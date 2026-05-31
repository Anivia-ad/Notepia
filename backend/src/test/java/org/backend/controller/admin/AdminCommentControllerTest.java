package org.backend.controller.admin;

import org.backend.exception.BusinessException;
import org.backend.exception.GlobalExceptionHandler;
import org.backend.service.CommentService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import static org.mockito.Mockito.doNothing;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Story 5.4：管理员删除评论。
 *
 * 用 standaloneSetup 直接挂 controller，不拉起完整 ApplicationContext。鉴权层
 * （JwtTokenAdminInterceptor）的覆盖见 Story 1.3 的 JwtTokenAdminInterceptorTest，
 * 本测试只关心 controller 与 service 的契约。
 */
class AdminCommentControllerTest {

    private final CommentService commentService = org.mockito.Mockito.mock(CommentService.class);
    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        AdminCommentController controller = new AdminCommentController();
        ReflectionTestUtils.setField(controller, "commentService", commentService);
        mvc = MockMvcBuilders
                .standaloneSetup(controller)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @Test
    void shouldReturnSuccessWhenAdminDeleteComment() throws Exception {
        doNothing().when(commentService).adminDelete(7);

        mvc.perform(delete("/api/admin/comment/7"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(1));

        verify(commentService).adminDelete(7);
    }

    @Test
    void shouldReturnBusinessErrorWhenCommentNotFound() throws Exception {
        doThrow(new BusinessException("评论不存在")).when(commentService).adminDelete(404);

        mvc.perform(delete("/api/admin/comment/404"))
                .andExpect(jsonPath("$.code").value(0))
                .andExpect(jsonPath("$.message").value("评论不存在"));
    }
}
