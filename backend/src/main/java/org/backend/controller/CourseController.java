package org.backend.controller;

/**
 * 课程接口控制器，提供课程列表查询能力。
 */

import lombok.extern.slf4j.Slf4j;
import org.backend.entity.Result;
import org.backend.service.CourseService;
import org.backend.vo.CourseListItemVO;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@Slf4j
@RequestMapping("/api/course")
@RestController
public class CourseController {
    @Autowired
    private CourseService courseService;

    @GetMapping
    public Result list() {
        log.info("查询全部课程信息：");
        List<CourseListItemVO> courseList = courseService.list();
        return Result.success(courseList);
    }
}
