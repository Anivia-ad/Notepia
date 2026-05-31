package org.backend.service;

import org.backend.vo.AdminStatsContentHealthVO;
import org.backend.vo.AdminStatsTimelinePointVO;
import org.backend.vo.AdminStatsTopUserVO;
import org.backend.vo.AdminStatsVO;

import java.util.List;

public interface AdminStatsService {
    AdminStatsVO getOverview();

    List<AdminStatsTimelinePointVO> getTimeline(int range);

    List<AdminStatsTopUserVO> getTopUsers(int limit);

    AdminStatsContentHealthVO getContentHealth();
}
