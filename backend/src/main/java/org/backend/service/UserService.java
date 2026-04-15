package org.backend.service;

/**
 * 用户业务服务接口，定义登录等用户相关操作。
 */

import jakarta.validation.Valid;
import org.backend.dto.LoginRequest;
import org.backend.dto.RegisterRequest;
import org.backend.vo.LoginResponse;

public interface UserService {
    LoginResponse login(@Valid LoginRequest request);

    LoginResponse register(@Valid RegisterRequest request);
}
