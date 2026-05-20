package org.backend.service.impl;

import org.backend.mapper.AdminMapper;
import org.backend.service.AdminStatsService;
import org.backend.vo.AdminStatsVO;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;

@Service
public class AdminStatsServiceImpl implements AdminStatsService {

    @Autowired
    private AdminMapper adminMapper;

    @Override
    @Cacheable(cacheNames = "adminStats", key = "'overview'")
    public AdminStatsVO getStats() {
        return AdminStatsVO.builder()
                .totalUsers(adminMapper.countUsers())
                .totalNotes(adminMapper.countNotes())
                .totalComments(adminMapper.countComments())
                .totalViews(adminMapper.sumNoteViews())
                .topCourses(adminMapper.listTopCoursesByNoteCount())
                .build();
    }
}
