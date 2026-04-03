package org.backend.mapper;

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
}
