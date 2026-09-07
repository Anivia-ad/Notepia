package org.backend.service;

import org.backend.dto.CourseDTO;
import org.backend.dto.CoursesPageQueryDTO;
import org.backend.entity.Course;
import org.backend.vo.PageResult;

import java.util.List;

public interface AdminCourseService {
    PageResult<Course> list(CoursesPageQueryDTO queryParam);

    void add(CourseDTO courseDTO);

    List<String> listDepartments();

    void update(Integer id, CourseDTO courseDTO);

    void delete(Integer id);
}
