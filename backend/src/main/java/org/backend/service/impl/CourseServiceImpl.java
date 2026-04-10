package org.backend.service.impl;

/**
 * 课程业务服务实现，负责课程数据查询。
 */

import org.backend.entity.Course;
import org.backend.mapper.CourseMapper;
import org.backend.service.CourseService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class CourseServiceImpl implements CourseService {

    @Autowired
    private CourseMapper courseMapper;

    @Override
    public List<Course> list() {
        return courseMapper.findAll();
    }
}
