package org.backend.service.impl;

import me.chanjar.weixin.common.api.WxConsts;
import me.chanjar.weixin.common.bean.menu.WxMenu;
import me.chanjar.weixin.common.bean.menu.WxMenuButton;
import me.chanjar.weixin.common.error.WxError;
import me.chanjar.weixin.common.error.WxErrorException;
import me.chanjar.weixin.mp.api.WxMpMenuService;
import me.chanjar.weixin.mp.api.WxMpService;
import org.backend.constant.WeChatMenuConstant;
import org.backend.exception.BusinessException;
import org.backend.properties.WeChatMpProperties;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class WeChatMenuServiceImplTest {

    @Test
    @DisplayName("发布公众号自定义菜单时对齐真实路由并裁减首期 3 个 AI 占位 CLICK 菜单")
    void createCustomMenuAlignsRoutesAndPrunesPlaceholderAiClickMenus() throws Exception {
        WxMpService wxMpService = mock(WxMpService.class);
        WxMpMenuService wxMpMenuService = mock(WxMpMenuService.class);
        when(wxMpService.getMenuService()).thenReturn(wxMpMenuService);

        WeChatMpProperties properties = new WeChatMpProperties();
        properties.setFrontendUrl("https://h5.example.com/");
        properties.setBackendUrl("https://api.example.com/");

        WeChatMenuServiceImpl service = new WeChatMenuServiceImpl(wxMpService, properties);
        service.createCustomMenu();

        ArgumentCaptor<WxMenu> menuCaptor = ArgumentCaptor.forClass(WxMenu.class);
        verify(wxMpMenuService).menuCreate(menuCaptor.capture());

        List<WxMenuButton> topButtons = menuCaptor.getValue().getButtons();
        assertEquals(3, topButtons.size());
        assertEquals(List.of("发现笔记", "AI 助学", "我的服务"),
                topButtons.stream().map(WxMenuButton::getName).toList());

        List<WxMenuButton> discoverButtons = topButtons.get(0).getSubButtons();
        assertEquals(3, discoverButtons.size());
        assertViewButton(discoverButtons.get(0), "热门精选", "https://h5.example.com/notes");
        assertViewButton(discoverButtons.get(1), "课程分类", "https://h5.example.com/courses");
        assertViewButton(discoverButtons.get(2), "Markdown创作", "https://h5.example.com/note/publish");

        List<WxMenuButton> aiButtons = topButtons.get(1).getSubButtons();
        assertEquals(2, aiButtons.size());
        assertViewButton(aiButtons.get(0), "对话研讨", "https://h5.example.com/ai-chat");
        assertViewButton(aiButtons.get(1), "思维导图", "https://h5.example.com/mindmap");

        List<WxMenuButton> serviceButtons = topButtons.get(2).getSubButtons();
        assertEquals(4, serviceButtons.size());
        assertViewButton(serviceButtons.get(0), "快捷登录", "https://api.example.com/api/oauth/authorize/wechat_mp");
        assertViewButton(serviceButtons.get(1), "我的笔记", "https://h5.example.com/user/my-notes");
        assertClickButton(serviceButtons.get(2), "扫码登录", WeChatMenuConstant.MENU_QR_LOGIN);
        assertClickButton(serviceButtons.get(3), "关于反馈", WeChatMenuConstant.MENU_ABOUT);

        List<WxMenuButton> allSubButtons = topButtons.stream()
                .flatMap(col -> col.getSubButtons().stream())
                .toList();
        assertFalse(allSubButtons.stream().anyMatch(btn ->
                "今日精选".equals(btn.getName())
                        || "随堂测验".equals(btn.getName())
                        || "速读摘要".equals(btn.getName())));
        assertFalse(allSubButtons.stream().anyMatch(btn ->
                btn.getUrl() != null && (btn.getUrl().endsWith("/editor") || btn.getUrl().endsWith("/user/favorites"))));
    }

    @Test
    @DisplayName("微信菜单接口异常时转换为 BusinessException")
    void createCustomMenuWrapsWxErrorAsBusinessException() throws Exception {
        WxMpService wxMpService = mock(WxMpService.class);
        WxMpMenuService wxMpMenuService = mock(WxMpMenuService.class);
        when(wxMpService.getMenuService()).thenReturn(wxMpMenuService);
        doThrow(new WxErrorException(WxError.builder().errorCode(40018).errorMsg("invalid button").build()))
                .when(wxMpMenuService).menuCreate(any(WxMenu.class));

        WeChatMpProperties properties = new WeChatMpProperties();
        properties.setFrontendUrl("https://h5.example.com");
        properties.setBackendUrl("https://api.example.com");

        WeChatMenuServiceImpl service = new WeChatMenuServiceImpl(wxMpService, properties);
        BusinessException ex = assertThrows(BusinessException.class, service::createCustomMenu);
        assertTrue(ex.getMessage().contains("invalid button"));
    }

    private static void assertViewButton(WxMenuButton button, String expectedName, String expectedUrl) {
        assertEquals(WxConsts.MenuButtonType.VIEW, button.getType());
        assertEquals(expectedName, button.getName());
        assertEquals(expectedUrl, button.getUrl());
    }

    private static void assertClickButton(WxMenuButton button, String expectedName, String expectedKey) {
        assertEquals(WxConsts.MenuButtonType.CLICK, button.getType());
        assertEquals(expectedName, button.getName());
        assertEquals(expectedKey, button.getKey());
    }
}
