package org.backend.service;

import org.backend.entity.Course;

import java.util.List;

public interface CourseService {

    /**
     * 显示所有课程列表
     *
     * @return
     */
    List<Course> list();
}
