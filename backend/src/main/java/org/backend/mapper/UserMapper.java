package org.backend.mapper;

import jakarta.validation.constraints.NotBlank;
import org.apache.ibatis.annotations.Mapper;
import org.backend.entity.User;

@Mapper
public interface UserMapper {

    /**
     * 根据username查找
     *
     * @param username
     * @return
     */
    User findByUsername(@NotBlank(message = "用户名不能为空") String username);

    Integer countByUsername(String username);

    Integer countByEmail(String email);

    int insert(User user);
}
