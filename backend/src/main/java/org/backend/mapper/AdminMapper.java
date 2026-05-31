package org.backend.mapper;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.backend.vo.AdminCourseStatsItemVO;
import org.backend.vo.AdminDailyCountVO;
import org.backend.vo.AdminStatsTopUserVO;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

@Mapper
public interface AdminMapper {
    Long countUsers();

    Long countNotes();

    Long countComments();

    Long sumNoteViews();

    List<AdminCourseStatsItemVO> listTopCoursesByNoteCount();

    List<AdminDailyCountVO> countNewUsersByDay(@Param("startTime") LocalDateTime startTime);

    List<AdminDailyCountVO> countNewNotesByDay(@Param("startTime") LocalDateTime startTime);

    List<AdminDailyCountVO> countNewCommentsByDay(@Param("startTime") LocalDateTime startTime);

    List<AdminStatsTopUserVO> listTopActiveUsers(@Param("limit") int limit);

    BigDecimal avgViewsPerNote();

    Long activeUserCountSince(@Param("startTime") LocalDateTime startTime);
}
