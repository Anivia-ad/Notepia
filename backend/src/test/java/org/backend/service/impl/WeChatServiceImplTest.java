package org.backend.service.impl;

import me.chanjar.weixin.mp.api.WxMpService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class WeChatServiceImplTest {

    private final WxMpService wxMpService = mock(WxMpService.class);

    @Test
    @DisplayName("验签有效时返回 echostr，验签无效时返回 null")
    void testVerifyPortal() {
        WeChatServiceImpl service = new WeChatServiceImpl(wxMpService);

        when(wxMpService.checkSignature("100", "200", "sig_ok")).thenReturn(true);
        when(wxMpService.checkSignature("100", "200", "sig_bad")).thenReturn(false);

        assertEquals("echostr_val", service.verifyPortal("sig_ok", "100", "200", "echostr_val"));
        assertNull(service.verifyPortal("sig_bad", "100", "200", "echostr_val"));
    }
}
