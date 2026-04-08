package org.backend.service;

import jakarta.validation.Valid;
import org.backend.dto.LoginRequest;
import org.backend.dto.LoginResponse;

public interface UserService {
    LoginResponse login(@Valid LoginRequest request);
}
