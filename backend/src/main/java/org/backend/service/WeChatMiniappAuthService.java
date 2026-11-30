package org.backend.service;

import org.backend.dto.WeChatMiniappSessionDTO;
import org.backend.vo.LoginResponse;
/**
 * 微信小程序一键登录服务（code2Session 校验 + 本地账号查找/自动建号与 JWT 签发）。
 */
public interface WeChatMiniappAuthService {
    /**
     * 通过小程序临时登录凭证 code 完成登录并返回本站 LoginResponse。
     */
    LoginResponse login(String code);
    /**
     * 调用微信 sns/jscode2session 校验临时 code 并换取 openId（及可选 unionId）。
     */
    WeChatMiniappSessionDTO code2Session(String code);
}