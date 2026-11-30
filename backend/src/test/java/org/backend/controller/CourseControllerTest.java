package org.backend.controller;

import org.backend.exception.GlobalExceptionHandler;
import org.backend.service.CourseService;
import org.backend.vo.CourseListItemVO;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.time.LocalDateTime;
import java.util.List;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class CourseControllerTest {

    private final CourseService courseService = mock(CourseService.class);
    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        CourseController controller = new CourseController();
        ReflectionTestUtils.setField(controller, "courseService", courseService);
        mvc = MockMvcBuilders
                .standaloneSetup(controller)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @Test
    void listShouldSerializeCoursesWithNoteCounts() throws Exception {
        LocalDateTime now = LocalDateTime.of(2026, 11, 28, 12, 0);
        when(courseService.list()).thenReturn(List.of(
                new CourseListItemVO(9, "计算机网络", "计算机科学与技术学院", now, now, 3),
                new CourseListItemVO(5, "数字逻辑与数字系统", "计算机科学与技术学院", now, now, 0)
        ));

        mvc.perform(get("/api/course"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(1))
                .andExpect(jsonPath("$.data[0].id").value(9))
                .andExpect(jsonPath("$.data[0].name").value("计算机网络"))
                .andExpect(jsonPath("$.data[0].department").value("计算机科学与技术学院"))
                .andExpect(jsonPath("$.data[0].noteCount").value(3))
                .andExpect(jsonPath("$.data[1].id").value(5))
                .andExpect(jsonPath("$.data[1].noteCount").value(0));

        verify(courseService).list();
    }
}
