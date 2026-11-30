package org.backend.service.impl;

import me.chanjar.weixin.common.bean.menu.WxMenu;
import me.chanjar.weixin.common.bean.menu.WxMenuButton;
import me.chanjar.weixin.mp.api.WxMpMenuService;
import me.chanjar.weixin.mp.api.WxMpService;
import org.backend.properties.WeChatMpProperties;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class WeChatMenuServiceImplTest {

    @Test
    @DisplayName("发布公众号自定义菜单时，快捷登录跳转指向 /api/oauth/authorize/wechat_mp")
    void createCustomMenuUsesWeChatMpAuthorizeEndpoint() throws Exception {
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

        WxMenuButton quickLoginButton = menuCaptor.getValue().getButtons().stream()
                .flatMap(col -> col.getSubButtons().stream())
                .filter(btn -> "快捷登录".equals(btn.getName()))
                .findFirst()
                .orElse(null);

        assertNotNull(quickLoginButton);
        assertEquals("https://api.example.com/api/oauth/authorize/wechat_mp", quickLoginButton.getUrl());
    }
}
