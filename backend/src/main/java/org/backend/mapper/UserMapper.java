package org.backend.mapper;

import jakarta.validation.constraints.NotBlank;
import org.apache.ibatis.annotations.Mapper;
import org.backend.entity.User;

@Mapper
public interface UserMapper {
    User findByUsername(@NotBlank(message = "用户名不能为空") String username);
}
