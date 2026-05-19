package org.backend.controller.admin;

import lombok.extern.slf4j.Slf4j;
import org.backend.entity.Result;
import org.backend.service.AdminStatsService;
import org.backend.vo.AdminStatsVO;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.concurrent.TimeUnit;

@Slf4j
@RestController
@RequestMapping("/api/admin")
public class AdminStatsController {

    private static final String ADMIN_STATS_CACHE_KEY = "admin:stats";
    private static final long ADMIN_STATS_CACHE_TTL_MINUTES = 3L;

    @Autowired
    private AdminStatsService adminStatsService;

    @Autowired
    private RedisTemplate<String, Object> redisTemplate;

    @GetMapping("/stats")
    public Result status() {
        log.info("查询后台统计概览");
        AdminStatsVO cache = (AdminStatsVO) redisTemplate.opsForValue().get(ADMIN_STATS_CACHE_KEY);
        if (cache != null) {
            log.info("命中后台统计缓存，KEY={}", ADMIN_STATS_CACHE_KEY);
            return Result.success(cache);
        }

        AdminStatsVO stats = adminStatsService.getStats();
        redisTemplate.opsForValue().set(ADMIN_STATS_CACHE_KEY, stats, ADMIN_STATS_CACHE_TTL_MINUTES, TimeUnit.MINUTES);
        return Result.success(stats);
    }
}
