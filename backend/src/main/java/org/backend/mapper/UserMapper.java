package org.backend.mapper;

import jakarta.validation.constraints.NotBlank;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Select;
import org.backend.entity.User;
import org.backend.vo.UserProfileVO;
import org.backend.vo.UserStatsVO;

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

    @Select("select username, email, password, avatar, role, create_time, update_time, signature, followers, following from user where id = #{userId}")
    User getUserById(Integer userId);

    @Select("select total_notes,total_views,total_collections from user_status where user_id = #{userId}")
    UserStatsVO getUserStatsById(Integer userId);
}
