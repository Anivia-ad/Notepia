package org.backend.controller;

import org.backend.service.WeChatService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class WeChatControllerTest {

    private final WeChatService weChatService = mock(WeChatService.class);
    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(new WeChatController(weChatService)).build();
    }

    @Test
    @DisplayName("GET /wechat 验签成功返回 200 及 echostr")
    void testVerifySuccess() throws Exception {
        String signature = "valid_sig";
        String timestamp = "1700000000";
        String nonce = "123456";
        String echostr = "random_echo_string";

        when(weChatService.verifyPortal(signature, timestamp, nonce, echostr)).thenReturn(echostr);

        mockMvc.perform(get("/wechat")
                        .param("signature", signature)
                        .param("timestamp", timestamp)
                        .param("nonce", nonce)
                        .param("echostr", echostr))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.TEXT_PLAIN))
                .andExpect(content().string(echostr));
    }

    @Test
    @DisplayName("GET /api/wechat 验签成功同样支持")
    void testVerifyApiWechatSuccess() throws Exception {
        String signature = "valid_sig";
        String timestamp = "1700000000";
        String nonce = "123456";
        String echostr = "random_echo_string_api";

        when(weChatService.verifyPortal(signature, timestamp, nonce, echostr)).thenReturn(echostr);

        mockMvc.perform(get("/api/wechat")
                        .param("signature", signature)
                        .param("timestamp", timestamp)
                        .param("nonce", nonce)
                        .param("echostr", echostr))
                .andExpect(status().isOk())
                .andExpect(content().string(echostr));
    }

    @Test
    @DisplayName("缺少必要参数返回 400 Bad Request")
    void testVerifyMissingParams() throws Exception {
        mockMvc.perform(get("/wechat")
                        .param("signature", "sig")
                        .param("timestamp", "1700000000"))
                .andExpect(status().isBadRequest())
                .andExpect(content().string("Missing required parameters"));
    }

    @Test
    @DisplayName("签名不匹配返回 403 Forbidden")
    void testVerifyInvalidSignature() throws Exception {
        String signature = "invalid_sig";
        String timestamp = "1700000000";
        String nonce = "123456";
        String echostr = "echo";

        when(weChatService.verifyPortal(signature, timestamp, nonce, echostr)).thenReturn(null);

        mockMvc.perform(get("/wechat")
                        .param("signature", signature)
                        .param("timestamp", timestamp)
                        .param("nonce", nonce)
                        .param("echostr", echostr))
                .andExpect(status().isForbidden())
                .andExpect(content().string("Invalid signature"));
    }

    @Test
    @DisplayName("POST /wechat 透传报文与验签参数并返回被动 XML 响应")
    void testHandleMessagePostWechat() throws Exception {
        String requestXml = "<xml><MsgType><![CDATA[text]]></MsgType></xml>";
        String responseXml = "<xml><Content><![CDATA[ok]]></Content></xml>";

        when(weChatService.routeMessage(requestXml, "sig", "1700000000", "nonce1", "aes", "msgSig"))
                .thenReturn(responseXml);

        mockMvc.perform(post("/wechat")
                        .contentType(MediaType.APPLICATION_XML)
                        .content(requestXml)
                        .param("signature", "sig")
                        .param("timestamp", "1700000000")
                        .param("nonce", "nonce1")
                        .param("encrypt_type", "aes")
                        .param("msg_signature", "msgSig"))
                .andExpect(status().isOk())
                .andExpect(content().string(responseXml));

        verify(weChatService).routeMessage(requestXml, "sig", "1700000000", "nonce1", "aes", "msgSig");
    }

    @Test
    @DisplayName("POST /api/wechat 当服务返回 null 时兜底返回 success")
    void testHandleMessagePostApiWechatNullFallback() throws Exception {
        String requestXml = "<xml><MsgType><![CDATA[event]]></MsgType></xml>";

        when(weChatService.routeMessage(requestXml, "sig", "1700000000", "nonce1", null, null))
                .thenReturn(null);

        mockMvc.perform(post("/api/wechat")
                        .contentType(MediaType.APPLICATION_XML)
                        .content(requestXml)
                        .param("signature", "sig")
                        .param("timestamp", "1700000000")
                        .param("nonce", "nonce1"))
                .andExpect(status().isOk())
                .andExpect(content().string("success"));
    }
}
