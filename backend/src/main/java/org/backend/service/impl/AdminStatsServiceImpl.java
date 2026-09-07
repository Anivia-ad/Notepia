package org.backend.service.impl;

import static org.backend.constant.MessageConstant.*;

import org.backend.exception.BusinessException;
import org.backend.mapper.AdminMapper;
import org.backend.service.AdminStatsService;
import org.backend.vo.AdminDailyCountVO;
import org.backend.vo.AdminStatsContentHealthVO;
import org.backend.vo.AdminStatsTimelinePointVO;
import org.backend.vo.AdminStatsTopUserVO;
import org.backend.vo.AdminStatsVO;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.ArrayList;

@Service
public class AdminStatsServiceImpl implements AdminStatsService {

    private static final Set<Integer> TIMELINE_RANGE_WHITELIST = new LinkedHashSet<>(List.of(7, 14, 30));
    private static final int TOP_USERS_DEFAULT_LIMIT = 5;
    private static final int TOP_USERS_MAX_LIMIT = 20;
    private static final int ACTIVE_USER_LOOKBACK_DAYS = 30;
    private static final int HEALTH_DECIMAL_SCALE = 2;

    @Autowired
    private AdminMapper adminMapper;

    @Override
    @Cacheable(cacheNames = "adminStats", key = "'overview'")
    public AdminStatsVO getOverview() {
        return AdminStatsVO.builder()
                .totalUsers(adminMapper.countUsers())
                .totalNotes(adminMapper.countNotes())
                .totalComments(adminMapper.countComments())
                .totalViews(adminMapper.sumNoteViews())
                .topCourses(adminMapper.listTopCoursesByNoteCount())
                .build();
    }

    @Override
    @Cacheable(cacheNames = "adminStats", key = "'timeline:' + #range")
    public List<AdminStatsTimelinePointVO> getTimeline(int range) {
        if (!TIMELINE_RANGE_WHITELIST.contains(range)) {
            throw new BusinessException(TIME_RANGE_INVALID);
        }

        LocalDate today = LocalDate.now();
        LocalDate startDate = today.minusDays(range - 1L);
        LocalDateTime startTime = LocalDateTime.of(startDate, LocalTime.MIN);

        Map<LocalDate, Long> users = toMap(adminMapper.countNewUsersByDay(startTime));
        Map<LocalDate, Long> notes = toMap(adminMapper.countNewNotesByDay(startTime));
        Map<LocalDate, Long> comments = toMap(adminMapper.countNewCommentsByDay(startTime));

        List<AdminStatsTimelinePointVO> timeline = new ArrayList<>(range);
        for (int offset = 0; offset < range; offset++) {
            LocalDate day = startDate.plusDays(offset);
            timeline.add(new AdminStatsTimelinePointVO(
                    day,
                    users.getOrDefault(day, 0L),
                    notes.getOrDefault(day, 0L),
                    comments.getOrDefault(day, 0L)
            ));
        }
        return timeline;
    }

    @Override
    @Cacheable(cacheNames = "adminStats", key = "'topUsers:' + #limit")
    public List<AdminStatsTopUserVO> getTopUsers(int limit) {
        int normalized = normalizeTopUsersLimit(limit);
        return adminMapper.listTopActiveUsers(normalized);
    }

    @Override
    @Cacheable(cacheNames = "adminStats", key = "'contentHealth'")
    public AdminStatsContentHealthVO getContentHealth() {
        long totalUsers = nullToZero(adminMapper.countUsers());
        long totalNotes = nullToZero(adminMapper.countNotes());
        long totalComments = nullToZero(adminMapper.countComments());
        BigDecimal avgViewsRaw = adminMapper.avgViewsPerNote();
        long activeUsers = nullToZero(adminMapper.activeUserCountSince(
                LocalDateTime.of(LocalDate.now().minusDays(ACTIVE_USER_LOOKBACK_DAYS - 1L), LocalTime.MIN)
        ));

        BigDecimal commentsPerNote = totalNotes == 0
                ? BigDecimal.ZERO.setScale(HEALTH_DECIMAL_SCALE, RoundingMode.HALF_UP)
                : BigDecimal.valueOf(totalComments)
                        .divide(BigDecimal.valueOf(totalNotes), HEALTH_DECIMAL_SCALE, RoundingMode.HALF_UP);

        BigDecimal avgViewsPerNote = avgViewsRaw == null
                ? BigDecimal.ZERO.setScale(HEALTH_DECIMAL_SCALE, RoundingMode.HALF_UP)
                : avgViewsRaw.setScale(HEALTH_DECIMAL_SCALE, RoundingMode.HALF_UP);

        BigDecimal activeUserRatio = totalUsers == 0
                ? BigDecimal.ZERO.setScale(HEALTH_DECIMAL_SCALE, RoundingMode.HALF_UP)
                : BigDecimal.valueOf(activeUsers)
                        .divide(BigDecimal.valueOf(totalUsers), HEALTH_DECIMAL_SCALE, RoundingMode.HALF_UP);

        return new AdminStatsContentHealthVO(commentsPerNote, avgViewsPerNote, activeUserRatio);
    }

    private int normalizeTopUsersLimit(int limit) {
        if (limit < 1) {
            return TOP_USERS_DEFAULT_LIMIT;
        }
        return Math.min(limit, TOP_USERS_MAX_LIMIT);
    }

    private Map<LocalDate, Long> toMap(List<AdminDailyCountVO> rows) {
        Map<LocalDate, Long> map = new HashMap<>();
        if (rows == null) {
            return map;
        }
        for (AdminDailyCountVO row : rows) {
            if (row.getDate() != null) {
                map.put(row.getDate(), nullToZero(row.getCount()));
            }
        }
        return map;
    }

    private long nullToZero(Long value) {
        return value == null ? 0L : value;
    }
}
