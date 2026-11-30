package org.backend.service.impl;

import cn.hutool.core.util.StrUtil;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.extern.slf4j.Slf4j;
import me.zhyd.oauth.model.AuthUser;
import org.backend.dto.WeChatMiniappSessionDTO;
import org.backend.exception.BusinessException;
import org.backend.properties.WeChatMiniappProperties;
import org.backend.service.OAuthLoginService;
import org.backend.service.WeChatMiniappAuthService;
import org.backend.vo.LoginResponse;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.util.UriComponentsBuilder;

import java.net.URI;
import java.net.http.HttpClient;
import java.time.Duration;

import static org.backend.constant.MessageConstant.*;

@Slf4j
@Service
public class WeChatMiniappAuthServiceImpl implements WeChatMiniappAuthService {

    public static final String PROVIDER = "wechat_miniapp";
    private static final String DEFAULT_CODE2SESSION_URL = "https://api.weixin.qq.com/sns/jscode2session";
    private static final String DEFAULT_NICKNAME = "微信用户";
    private static final Duration HTTP_TIMEOUT = Duration.ofSeconds(5);

    private final WeChatMiniappProperties properties;
    private final OAuthLoginService oAuthLoginService;
    private final RestClient restClient;
    private final ObjectMapper objectMapper;

    @Autowired
    public WeChatMiniappAuthServiceImpl(WeChatMiniappProperties properties,
                                        OAuthLoginService oAuthLoginService) {
        this(properties, oAuthLoginService, buildDefaultRestClient(), new ObjectMapper());
    }

    WeChatMiniappAuthServiceImpl(WeChatMiniappProperties properties,
                                 OAuthLoginService oAuthLoginService,
                                 RestClient restClient,
                                 ObjectMapper objectMapper) {
        this.properties = properties;
        this.oAuthLoginService = oAuthLoginService;
        this.restClient = restClient;
        this.objectMapper = objectMapper;
    }

    private static RestClient buildDefaultRestClient() {
        HttpClient httpClient = HttpClient.newBuilder()
                .connectTimeout(HTTP_TIMEOUT)
                .build();
        JdkClientHttpRequestFactory requestFactory = new JdkClientHttpRequestFactory(httpClient);
        requestFactory.setReadTimeout(HTTP_TIMEOUT);
        return RestClient.builder()
                .requestFactory(requestFactory)
                .build();
    }

    @Override
    public LoginResponse login(String code) {
        if (StrUtil.isBlank(code)) {
            throw new BusinessException(MINIAPP_CODE_REQUIRED);
        }

        WeChatMiniappSessionDTO session = code2Session(code.trim());
        String openId = session.openId();
        String suffix = openId.length() > 8 ? openId.substring(openId.length() - 8) : openId;

        AuthUser identity = AuthUser.builder()
                .uuid(openId)
                .username("wxma_" + suffix)
                .nickname(DEFAULT_NICKNAME)
                .source(PROVIDER)
                .build();

        return oAuthLoginService.login(PROVIDER, identity);
    }

    @Override
    public WeChatMiniappSessionDTO code2Session(String code) {
        if (StrUtil.isBlank(code)) {
            throw new BusinessException(MINIAPP_CODE_REQUIRED);
        }
        if (properties == null || !properties.isConfigured()) {
            log.warn("微信小程序登录失败：未配置 notepia.wechat.miniapp.app-id 或 app-secret");
            throw new BusinessException(MINIAPP_LOGIN_UNAVAILABLE);
        }

        String trimmedCode = code.trim();
        String configuredUrl = StrUtil.trim(properties.getCode2sessionUrl());
        String endpoint = StrUtil.blankToDefault(configuredUrl, DEFAULT_CODE2SESSION_URL);
        URI uri = UriComponentsBuilder.fromUriString(endpoint)
                .queryParam("appid", properties.getAppId().trim())
                .queryParam("secret", properties.getAppSecret().trim())
                .queryParam("js_code", trimmedCode)
                .queryParam("grant_type", "authorization_code")
                .build()
                .encode()
                .toUri();

        String responseBody;
        try {
            responseBody = restClient.get()
                    .uri(uri)
                    .retrieve()
                    .body(String.class);
        } catch (RestClientException e) {
            log.warn("调用微信 code2Session 网络或超时异常: {}", e.getClass().getSimpleName());
            throw new BusinessException(MINIAPP_SERVICE_BUSY);
        }

        if (StrUtil.isBlank(responseBody)) {
            log.warn("微信 code2Session 返回空响应体");
            throw new BusinessException(MINIAPP_SERVICE_BUSY);
        }

        try {
            JsonNode root = objectMapper.readTree(responseBody);
            int errcode = root.path("errcode").asInt(0);
            if (errcode != 0) {
                String errmsg = root.path("errmsg").asText("");
                log.warn("微信 code2Session 校验未通过: errcode={}, errmsg={}", errcode, errmsg);
                throw new BusinessException(mapWeChatErrorMessage(errcode));
            }

            String openId = root.path("openid").asText("").trim();
            if (StrUtil.isBlank(openId)) {
                log.warn("微信 code2Session 响应缺少 openid");
                throw new BusinessException(MINIAPP_AUTH_FAILED);
            }

            String unionId = StrUtil.trimToNull(root.path("unionid").asText(null));
            // session_key 直接丢弃，不落库、不进 JWT、不打日志
            return new WeChatMiniappSessionDTO(openId, unionId);
        } catch (BusinessException e) {
            throw e;
        } catch (Exception e) {
            log.warn("解析微信 code2Session 响应失败: {}", e.getClass().getSimpleName());
            throw new BusinessException(MINIAPP_SERVICE_BUSY);
        }
    }

    private String mapWeChatErrorMessage(int errcode) {
        return switch (errcode) {
            case 40029, 40163 -> MINIAPP_AUTH_FAILED;
            case 45011 -> MINIAPP_LOGIN_RATE_LIMITED;
            case 40226 -> MINIAPP_ACCOUNT_RESTRICTED;
            case -1 -> MINIAPP_SERVICE_BUSY;
            default -> MINIAPP_AUTH_FAILED;
        };
    }
}