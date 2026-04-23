package org.backend.mapper;

import jakarta.validation.constraints.NotBlank;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Select;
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
    User findByUsername(@NotBlank(message = "用户名不能为空") String username);

    Integer countByUsername(String username);

    Integer countByEmail(String email);

    int insert(User user);

    @Select("select id, username, email, password, avatar, nickname, bio, role, create_time, update_time from user where id = #{userId}")
    User getUserById(Integer userId);

    @Select("select id, username, email, password, avatar, nickname, bio, role, create_time, update_time from user where email = #{email}")
    User getUserByEmail(String email);

    @Select("select count(*) as total_notes, coalesce(sum(view_count), 0) as total_views, 0 as total_collections from note where user_id = #{userId}")
    UserStatsVO getUserStatsById(Integer userId);

    int update(User user);

    int deleteUser(Integer userId);
}
