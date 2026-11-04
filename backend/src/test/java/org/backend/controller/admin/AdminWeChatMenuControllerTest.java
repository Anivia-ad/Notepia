package org.backend.controller.admin;

import org.backend.exception.GlobalExceptionHandler;
import org.backend.service.WeChatMenuService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * AdminWeChatMenuController 契约与边界测试
 * 确保管理端发布端点正常工作，且免鉴权的调试别名 /api/wechat/menu 被彻底封堵。
 */
class AdminWeChatMenuControllerTest {

    private final WeChatMenuService weChatMenuService = mock(WeChatMenuService.class);
    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        AdminWeChatMenuController controller = new AdminWeChatMenuController(weChatMenuService);
        mvc = MockMvcBuilders
                .standaloneSetup(controller)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @Test
    void shouldPublishMenuSuccessfullyUnderAdminNamespace() throws Exception {
        doNothing().when(weChatMenuService).createCustomMenu();

        mvc.perform(post("/api/admin/wechat/menu/publish"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(1))
                .andExpect(jsonPath("$.data").value("微信公众号自定义菜单发布成功"));

        verify(weChatMenuService, times(1)).createCustomMenu();
    }

    @Test
    void shouldRejectWhenCallingLegacyUnauthorizedAlias() throws Exception {
        // 确保免鉴权的开放别名 /api/wechat/menu/publish 已被移除，返回未找到资源错误
        mvc.perform(post("/api/wechat/menu/publish"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(0))
                .andExpect(jsonPath("$.errorCode").value("RESOURCE_NOT_FOUND"));

        verifyNoInteractions(weChatMenuService);
    }
}
