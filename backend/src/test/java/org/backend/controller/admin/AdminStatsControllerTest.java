package org.backend.controller.admin;

import org.backend.exception.BusinessException;
import org.backend.exception.GlobalExceptionHandler;
import org.backend.service.AdminStatsService;
import org.backend.vo.AdminStatsContentHealthVO;
import org.backend.vo.AdminStatsTimelinePointVO;
import org.backend.vo.AdminStatsTopUserVO;
import org.backend.vo.AdminStatsVO;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.doThrow;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Story 7.2：后台更丰富图表。
 *
 * 用 standaloneSetup 直接挂 controller，配合 Mockito mock service。鉴权层
 * 的覆盖见 JwtTokenAdminInterceptorTest，本测试只关心 controller 与 service 的契约
 * 以及 GlobalExceptionHandler 对 BusinessException 的翻译。
 */
class AdminStatsControllerTest {

    private final AdminStatsService adminStatsService = org.mockito.Mockito.mock(AdminStatsService.class);
    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        AdminStatsController controller = new AdminStatsController();
        ReflectionTestUtils.setField(controller, "adminStatsService", adminStatsService);
        mvc = MockMvcBuilders
                .standaloneSetup(controller)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @Test
    void shouldReturnOverviewSuccessfully() throws Exception {
        AdminStatsVO vo = AdminStatsVO.builder()
                .totalUsers(10L)
                .totalNotes(20L)
                .totalComments(30L)
                .totalViews(400L)
                .topCourses(List.of())
                .build();
        when(adminStatsService.getOverview()).thenReturn(vo);

        mvc.perform(get("/api/admin/stats"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(1))
                .andExpect(jsonPath("$.data.totalUsers").value(10))
                .andExpect(jsonPath("$.data.totalNotes").value(20));

        verify(adminStatsService).getOverview();
    }

    @Test
    void shouldReturnTimelineSuccessfullyAndDelegateRange() throws Exception {
        LocalDate today = LocalDate.now();
        when(adminStatsService.getTimeline(7)).thenReturn(List.of(
                new AdminStatsTimelinePointVO(today.minusDays(6), 1L, 0L, 2L),
                new AdminStatsTimelinePointVO(today.minusDays(5), 0L, 0L, 0L),
                new AdminStatsTimelinePointVO(today, 3L, 4L, 5L)
        ));

        mvc.perform(get("/api/admin/stats/timeline").param("range", "7"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(1))
                .andExpect(jsonPath("$.data.length()").value(3))
                .andExpect(jsonPath("$.data[1].newUsers").value(0))
                .andExpect(jsonPath("$.data[2].newComments").value(5));

        verify(adminStatsService).getTimeline(7);
    }

    @Test
    void shouldReturnBusinessErrorWhenTimelineRangeInvalid() throws Exception {
        doThrow(new BusinessException("时间范围不合法")).when(adminStatsService).getTimeline(99);

        mvc.perform(get("/api/admin/stats/timeline").param("range", "99"))
                .andExpect(jsonPath("$.code").value(0))
                .andExpect(jsonPath("$.message").value("时间范围不合法"));
    }

    @Test
    void shouldReturnTopUsersWithDefaultLimit() throws Exception {
        when(adminStatsService.getTopUsers(5)).thenReturn(List.of(
                new AdminStatsTopUserVO(1, "alice", "/img/a.png", 8L, 12L, 100L),
                new AdminStatsTopUserVO(2, "bob", "/img/b.png", 5L, 6L, 60L)
        ));

        mvc.perform(get("/api/admin/stats/top-users"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(1))
                .andExpect(jsonPath("$.data.length()").value(2))
                .andExpect(jsonPath("$.data[0].username").value("alice"))
                .andExpect(jsonPath("$.data[0].noteCount").value(8));

        verify(adminStatsService).getTopUsers(eq(5));
    }

    @Test
    void shouldReturnContentHealthWithZeroFallback() throws Exception {
        AdminStatsContentHealthVO health = new AdminStatsContentHealthVO(
                BigDecimal.ZERO.setScale(2),
                BigDecimal.ZERO.setScale(2),
                BigDecimal.ZERO.setScale(2)
        );
        when(adminStatsService.getContentHealth()).thenReturn(health);

        mvc.perform(get("/api/admin/stats/content-health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(1))
                .andExpect(jsonPath("$.data.commentsPerNote").value(0))
                .andExpect(jsonPath("$.data.avgViewsPerNote").value(0))
                .andExpect(jsonPath("$.data.activeUserRatio").value(0));

        verify(adminStatsService).getContentHealth();
    }
}
