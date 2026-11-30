package org.backend.mapper;

import static org.backend.constant.MessageConstant.*;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import org.apache.ibatis.annotations.Mapper;
import org.backend.vo.CourseListItemVO;

import java.util.List;

@Mapper
public interface CourseMapper {

    /**
     * 查询所有课程及对应公开笔记数量
     *
     * @return
     */
    List<CourseListItemVO> findAll();

    int countById(@NotNull(message = COURSE_REQUIRED) @Positive(message = COURSE_ID_INVALID) Integer courseId);
}
