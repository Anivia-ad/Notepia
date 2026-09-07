package org.backend.mapper;

import static org.backend.constant.MessageConstant.*;

import jakarta.validation.constraints.NotNull;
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

    int countById(@NotNull(message = COURSE_REQUIRED) @Positive(message = COURSE_ID_INVALID) Integer courseId);
}
