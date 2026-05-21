package org.backend.service.impl;

import com.github.pagehelper.Page;
import com.github.pagehelper.PageHelper;
import lombok.extern.slf4j.Slf4j;
import org.backend.dto.CourseDTO;
import org.backend.dto.CoursesPageQueryDTO;
import org.backend.entity.Course;
import org.backend.mapper.AdminCourseMapper;
import org.backend.service.AdminCourseService;
import org.backend.vo.PageResult;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.List;

@Service
@Slf4j
public class AdminCourseServiceImpl implements AdminCourseService {
    @Autowired
    private AdminCourseMapper adminCourseMapper;

    @Override
    public PageResult<Course> list(CoursesPageQueryDTO queryParam) {
        log.info("管理员查询课程列表");
        int page = normalizePage(queryParam.getPage());
        int pageSize = normalizePageSize(queryParam.getPageSize());

        queryParam.setPage(page);
        queryParam.setPageSize(pageSize);

        PageHelper.startPage(page, pageSize);
        Page<Course> result = adminCourseMapper.coursePageQuery(queryParam);
        return new PageResult<>(result.getTotal(), result.getResult());
    }

    @Override
    public void add(CourseDTO courseDTO) {
        log.info("管理员增加课程");
        courseDTO.setCreateTime(LocalDateTime.now());
        courseDTO.setUpdateTime(LocalDateTime.now());
        adminCourseMapper.add(courseDTO);
    }

    @Override
    public List<String> listDepartments() {
        log.info("管理员查询课程院系列表");
        return adminCourseMapper.listDepartments();
    }

    private int normalizePage(Integer page) {
        return page == null || page < 1 ? 1 : page;
    }

    private int normalizePageSize(Integer pageSize) {
        if (pageSize == null || pageSize < 1) {
            return 10;
        }
        return Math.min(pageSize, 50);
    }
}
