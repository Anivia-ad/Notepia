package org.backend.service;

import org.backend.vo.CourseListItemVO;

import java.util.List;

public interface CourseService {

    /**
     * 显示所有课程列表（包含各课程公开笔记数）
     *
     * @return
     */
    List<CourseListItemVO> list();
}
