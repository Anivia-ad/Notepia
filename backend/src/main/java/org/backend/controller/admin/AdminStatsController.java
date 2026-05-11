package org.backend.controller.admin;

import lombok.extern.slf4j.Slf4j;
import org.backend.entity.Result;
import org.backend.service.AdminStatsService;
import org.backend.vo.AdminStatsVO;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@Slf4j
@RestController
@RequestMapping("/api/admin")
public class AdminStatsController {

    @Autowired
    private AdminStatsService adminStatsService;

    @GetMapping("/stats")
    public Result status() {
        log.info("查询后台统计概览");
        AdminStatsVO stats = adminStatsService.getStats();
        return Result.success(stats);
    }
}
