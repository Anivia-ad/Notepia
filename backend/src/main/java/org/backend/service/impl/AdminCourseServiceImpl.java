package org.backend.service.impl;

import com.github.pagehelper.Page;
import com.github.pagehelper.PageHelper;
import lombok.extern.slf4j.Slf4j;
import org.backend.dto.CourseDTO;
import org.backend.dto.CoursesPageQueryDTO;
import org.backend.entity.Course;
import org.backend.exception.BusinessException;
import org.backend.mapper.AdminCourseMapper;
import org.backend.service.AdminCourseService;
import org.backend.vo.PageResult;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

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
    @Transactional(rollbackFor = Exception.class)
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

    @Override
    @Transactional(rollbackFor = Exception.class)
    public void update(Integer id, CourseDTO courseDTO) {
        log.info("管理员修改课程，ID: {}", id);
        
        // 检查课程名称和院系组合是否已存在（排除当前课程）
        int count = adminCourseMapper.checkNameDepartmentExists(
            courseDTO.getName(), 
            courseDTO.getDepartment(), 
            id
        );
        if (count > 0) {
            throw new BusinessException("课程名称和院系的组合已存在，请使用其他名称或院系");
        }
        
        courseDTO.setUpdateTime(LocalDateTime.now());
        adminCourseMapper.update(id, courseDTO);
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public void delete(Integer id) {
        log.info("管理员删除课程，ID: {}", id);
        
        // 检查是否有笔记关联该课程
        int noteCount = adminCourseMapper.countNotesByCourseId(id);
        if (noteCount > 0) {
            throw new BusinessException("该课程下还有 " + noteCount + " 篇笔记，无法删除。请先删除相关笔记。");
        }
        
        adminCourseMapper.delete(id);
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
