package org.backend.controller.admin;

import static org.backend.constant.MessageConstant.*;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Positive;
import lombok.extern.slf4j.Slf4j;
import org.backend.dto.CourseDTO;
import org.backend.dto.CoursesPageQueryDTO;
import org.backend.entity.Course;
import org.backend.entity.Result;
import org.backend.service.AdminCourseService;
import org.backend.vo.PageResult;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@Validated
@Slf4j
@RequestMapping("/api/admin/course")
public class AdminCourseController {
    @Autowired
    private AdminCourseService adminCourseService;

    //  分页展示课程列表
    @GetMapping
    public Result<PageResult<Course>> list(@Valid CoursesPageQueryDTO queryParam) {
        log.info("管理员查询课程列表");
        PageResult<Course> pageResult = adminCourseService.list(queryParam);
        return Result.success(pageResult);
    }

    // 查询数据库中已有课程院系列表
    @GetMapping("/departments")
    public Result<List<String>> departments() {
        log.info("管理员查询课程院系列表");
        List<String> departments = adminCourseService.listDepartments();
        return Result.success(departments);
    }

    //   增加课程
    @PostMapping("/add")
    public Result<Void> add(@Valid @RequestBody CourseDTO courseDTO) {
        log.info("管理员增加课程");
        adminCourseService.add(courseDTO);
        return Result.success();
    }

    //   修改课程
    @PutMapping("/{id}")
    public Result<Void> update(@PathVariable @Positive(message = COURSE_ID_INVALID) Integer id,
                               @Valid @RequestBody CourseDTO courseDTO) {
        log.info("管理员修改课程，ID: {}", id);
        adminCourseService.update(id, courseDTO);
        return Result.success();
    }

    //   删除课程
    @DeleteMapping("/{id}")
    public Result<Void> delete(@PathVariable @Positive(message = COURSE_ID_INVALID) Integer id) {
        log.info("管理员删除课程，ID: {}", id);
        adminCourseService.delete(id);
        return Result.success();
    }

}
