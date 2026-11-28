package org.backend.service.impl;

import org.backend.mapper.CourseMapper;
import org.backend.vo.CourseListItemVO;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.LocalDateTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class CourseServiceImplTest {

    private final CourseMapper courseMapper = mock(CourseMapper.class);
    private CourseServiceImpl courseService;

    @BeforeEach
    void setUp() {
        courseService = new CourseServiceImpl();
        ReflectionTestUtils.setField(courseService, "courseMapper", courseMapper);
    }

    @Test
    void listShouldReturnCoursesWithAggregatedNoteCounts() {
        LocalDateTime now = LocalDateTime.of(2026, 11, 28, 12, 0);
        List<CourseListItemVO> expected = List.of(
                new CourseListItemVO(9, "计算机网络", "计算机科学与技术学院", now, now, 3),
                new CourseListItemVO(5, "数字逻辑与数字系统", "计算机科学与技术学院", now, now, 0)
        );
        when(courseMapper.findAll()).thenReturn(expected);

        List<CourseListItemVO> actual = courseService.list();

        assertEquals(2, actual.size());
        assertEquals(3, actual.get(0).getNoteCount());
        assertEquals(0, actual.get(1).getNoteCount());
        verify(courseMapper).findAll();
    }
}
