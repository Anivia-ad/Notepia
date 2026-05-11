package org.backend.mapper;

import org.apache.ibatis.annotations.Mapper;
import org.backend.vo.AdminCourseStatsItemVO;

import java.util.List;

@Mapper
public interface AdminMapper {
    Long countUsers();

    Long countNotes();

    Long countComments();

    Long sumNoteViews();

    List<AdminCourseStatsItemVO> listTopCoursesByNoteCount();
}
