package org.backend.mapper;

import static org.backend.constant.MessageConstant.*;

import jakarta.validation.constraints.NotBlank;
import org.apache.ibatis.annotations.Mapper;
import org.backend.entity.User;
import org.backend.vo.UserStatsVO;

@Mapper
public interface UserMapper {

    /**
     * 根据username查找
     *
     * @param username
     * @return
     */
    User findByUsername(@NotBlank(message = USERNAME_REQUIRED) String username);

    Integer countByUsername(String username);

    Integer countByEmail(String email);

    int insert(User user);

    User getUserById(Integer userId);

    User getUserByEmail(String email);

    UserStatsVO getUserStatsById(Integer userId);

    int update(User user);

    int updateOAuthProfile(User user);

    int deleteUser(Integer userId);
}
