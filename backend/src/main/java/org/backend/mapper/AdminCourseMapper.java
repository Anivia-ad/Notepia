package org.backend.mapper;


import com.github.pagehelper.Page;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.backend.dto.CourseDTO;
import org.backend.dto.CoursesPageQueryDTO;
import org.backend.entity.Course;

import java.util.List;

@Mapper
public interface AdminCourseMapper {
    /**
     * 课程列表
     * @param queryParam
     * @return
     */
    Page<Course> coursePageQuery(CoursesPageQueryDTO queryParam);

    /**
     * 添加课程
     * @param courseDTO
     */
    void add(CourseDTO courseDTO);

    /**
     * 查询数据库中已有课程院系列表
     */
    List<String> listDepartments();

    /**
     * 修改课程
     * @param id 课程ID
     * @param courseDTO 课程信息
     */
    void update(@Param("id") Integer id, @Param("courseDTO") CourseDTO courseDTO);

    /**
     * 删除课程
     * @param id 课程ID
     */
    void delete(Integer id);

    /**
     * 检查课程名称和院系组合是否已存在（排除指定ID）
     * @param name 课程名称
     * @param department 院系
     * @param excludeId 排除的课程ID
     * @return 存在的记录数
     */
    int checkNameDepartmentExists(@Param("name") String name, 
                                   @Param("department") String department, 
                                   @Param("excludeId") Integer excludeId);

    /**
     * 检查课程是否有笔记关联
     * @param courseId 课程ID
     * @return 关联的笔记数量
     */
    int countNotesByCourseId(Integer courseId);
}
