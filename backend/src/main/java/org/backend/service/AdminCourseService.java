package org.backend.service;

import org.backend.dto.CourseDTO;
import org.backend.dto.CoursesPageQueryDTO;
import org.backend.vo.PageResult;
import org.springframework.stereotype.Service;

@Service
public interface AdminCourseService {
    PageResult list(CoursesPageQueryDTO queryParam);

    void add(CourseDTO courseDTO);
}
