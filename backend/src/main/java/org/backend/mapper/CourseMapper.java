package org.backend.mapper;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Positive;
import org.apache.ibatis.annotations.Mapper;
import org.backend.entity.Course;

import java.util.List;

@Mapper
public interface CourseMapper {

    /**
     * 查询所有课程
     *
     * @return
     */
    List<Course> findAll();

    int countById(@NotBlank(message = "课程不能为空") @Positive(message = "课程ID不合法") Integer courseId);
}
