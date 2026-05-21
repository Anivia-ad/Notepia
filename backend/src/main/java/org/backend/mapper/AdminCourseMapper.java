package org.backend.mapper;


import com.github.pagehelper.Page;
import org.apache.ibatis.annotations.Mapper;
import org.backend.dto.CourseDTO;
import org.backend.dto.CoursesPageQueryDTO;
import org.backend.entity.Course;

import java.util.List;

@Mapper
public interface AdminCourseMapper {
    /**
     * 课程列表
     * @param queryParam
     * @return
     */
    Page<Course> coursePageQuery(CoursesPageQueryDTO queryParam);

    /**
     * 添加课程
     * @param courseDTO
     */
    void add(CourseDTO courseDTO);

    /**
     * 查询数据库中已有课程院系列表
     */
    List<String> listDepartments();
}
