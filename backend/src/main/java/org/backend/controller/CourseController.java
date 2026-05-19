package org.backend.controller;

/**
 * 课程接口控制器，提供课程列表查询能力。
 */

import lombok.extern.slf4j.Slf4j;
import org.backend.entity.Course;
import org.backend.entity.Result;
import org.backend.service.CourseService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.redis.core.RedisTemplate;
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

    @Autowired
    private RedisTemplate<String, Object> redisTemplate;

    private static final String COURSE_LIST_CACHE_KEY = "course:list";

    @GetMapping
    public Result list() {
        log.info("查询全部课程信息：");

        List<Course> coursesCache = (List<Course>) redisTemplate.opsForValue().get(COURSE_LIST_CACHE_KEY);

        if (coursesCache != null) {
            log.info("Redis 缓存命中：key = {}", COURSE_LIST_CACHE_KEY);
            return Result.success(coursesCache);
        }

        List<Course> courseList = courseService.list();

        redisTemplate.opsForValue().set(
                COURSE_LIST_CACHE_KEY,
                courseList
        );
        log.info("Redis写入缓存， KEY = {}", COURSE_LIST_CACHE_KEY);
        return Result.success(courseList);
    }
}
