package org.backend.controller.admin;

import org.backend.exception.BusinessException;
import org.backend.exception.GlobalExceptionHandler;
import org.backend.service.NoteService;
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
 * Story 5.3：管理员删除笔记。
 *
 * 用 standaloneSetup 直接挂 controller，不拉起完整 ApplicationContext（项目依赖
 * MySQL/Redis 在测试时不可用）。鉴权层（JwtTokenAdminInterceptor）的覆盖见 Story 1.3
 * 的 JwtTokenAdminInterceptorTest，本测试只关心 controller 与 service 的契约。
 */
class AdminNoteControllerTest {

    private final NoteService noteService = org.mockito.Mockito.mock(NoteService.class);
    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        AdminNoteController controller = new AdminNoteController();
        ReflectionTestUtils.setField(controller, "noteService", noteService);
        mvc = MockMvcBuilders
                .standaloneSetup(controller)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @Test
    void shouldReturnSuccessWhenAdminDeleteNote() throws Exception {
        doNothing().when(noteService).adminDelete(42);

        mvc.perform(delete("/api/admin/note/42"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(1));

        verify(noteService).adminDelete(42);
    }

    @Test
    void shouldReturnBusinessErrorWhenNoteNotFound() throws Exception {
        doThrow(new BusinessException("笔记不存在")).when(noteService).adminDelete(99);

        mvc.perform(delete("/api/admin/note/99"))
                .andExpect(jsonPath("$.code").value(0))
                .andExpect(jsonPath("$.message").value("笔记不存在"));
    }
}
