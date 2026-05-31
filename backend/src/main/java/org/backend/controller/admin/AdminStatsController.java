package org.backend.controller.admin;

import lombok.extern.slf4j.Slf4j;
import org.backend.entity.Result;
import org.backend.service.AdminStatsService;
import org.backend.vo.AdminStatsContentHealthVO;
import org.backend.vo.AdminStatsTimelinePointVO;
import org.backend.vo.AdminStatsTopUserVO;
import org.backend.vo.AdminStatsVO;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@Slf4j
@RestController
@RequestMapping("/api/admin")
public class AdminStatsController {

    @Autowired
    private AdminStatsService adminStatsService;

    @GetMapping("/stats")
    public Result<AdminStatsVO> overview() {
        log.info("查询后台统计概览");
        return Result.success(adminStatsService.getOverview());
    }

    @GetMapping("/stats/timeline")
    public Result<List<AdminStatsTimelinePointVO>> timeline(
            @RequestParam(name = "range", defaultValue = "30") int range
    ) {
        log.info("查询后台统计时间序列，range={}", range);
        return Result.success(adminStatsService.getTimeline(range));
    }

    @GetMapping("/stats/top-users")
    public Result<List<AdminStatsTopUserVO>> topUsers(
            @RequestParam(name = "limit", defaultValue = "5") int limit
    ) {
        log.info("查询后台 Top 活跃用户，limit={}", limit);
        return Result.success(adminStatsService.getTopUsers(limit));
    }

    @GetMapping("/stats/content-health")
    public Result<AdminStatsContentHealthVO> contentHealth() {
        log.info("查询后台内容健康度");
        return Result.success(adminStatsService.getContentHealth());
    }
}
