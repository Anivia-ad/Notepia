package org.backend.dto;

/**
 * 微信 code2Session 校验成功后的服务端内部会话 DTO。
 * session_key 不透传、不落库、不返回前端；unionId 保留供后续开放平台打通扩展。
 */
public record WeChatMiniappSessionDTO(String openId, String unionId) {
}
