package org.backend.controller;

import org.backend.dto.NotePageQueryParam;
import org.backend.dto.NoteSearchQueryParam;
import org.backend.exception.BusinessException;
import org.backend.exception.GlobalExceptionHandler;
import org.backend.service.NoteService;
import org.backend.vo.NoteListItemVO;
import org.backend.vo.NoteSearchItemVO;
import org.backend.vo.PageResult;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.validation.beanvalidation.LocalValidatorFactoryBean;

import java.time.LocalDateTime;
import java.util.List;

import static org.backend.constant.MessageConstant.COURSE_ID_INVALID;
import static org.backend.constant.MessageConstant.NOTE_SORT_INVALID;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class NoteControllerTest {

    private final NoteService noteService = mock(NoteService.class);
    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        NoteController controller = new NoteController();
        ReflectionTestUtils.setField(controller, "noteService", noteService);

        LocalValidatorFactoryBean validator = new LocalValidatorFactoryBean();
        validator.afterPropertiesSet();

        mvc = MockMvcBuilders
                .standaloneSetup(controller)
                .setControllerAdvice(new GlobalExceptionHandler())
                .setValidator(validator)
                .build();
    }

    @Test
    void listShouldBindCourseIdAndSortParameters() throws Exception {
        LocalDateTime now = LocalDateTime.of(2026, 11, 28, 12, 0);
        when(noteService.list(any(NotePageQueryParam.class))).thenReturn(
                new PageResult<>(1L, List.of(
                        new NoteListItemVO(105, "TCP 考点汇总", 9, "计算机网络", 4, "chenmo", "陈默", 314, now)
                ))
        );

        mvc.perform(get("/api/note")
                        .param("page", "1")
                        .param("pageSize", "10")
                        .param("courseId", "9")
                        .param("sort", "popular"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(1))
                .andExpect(jsonPath("$.data.total").value(1))
                .andExpect(jsonPath("$.data.rows[0].viewCount").value(314));

        NotePageQueryParam expected = new NotePageQueryParam();
        expected.setPage(1);
        expected.setPageSize(10);
        expected.setCourseId(9);
        expected.setSort("popular");
        verify(noteService).list(expected);
    }

    @Test
    void searchShouldBindCourseIdAndSortAndSerializeNickname() throws Exception {
        LocalDateTime now = LocalDateTime.of(2026, 11, 28, 12, 0);
        when(noteService.search(any(NoteSearchQueryParam.class))).thenReturn(
                new PageResult<>(1L, List.of(
                        new NoteSearchItemVO(106, "TCP 可靠传输", "滑动窗口", 9, "计算机网络", 5, "linche", "林澈", 186, now)
                ))
        );

        mvc.perform(get("/api/note/search")
                        .param("keyword", "TCP")
                        .param("courseId", "9")
                        .param("sort", "popular")
                        .param("page", "1")
                        .param("pageSize", "10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(1))
                .andExpect(jsonPath("$.data.rows[0].nickname").value("林澈"))
                .andExpect(jsonPath("$.data.rows[0].courseId").value(9));

        NoteSearchQueryParam expected = new NoteSearchQueryParam();
        expected.setKeyword("TCP");
        expected.setCourseId(9);
        expected.setSort("popular");
        expected.setPage(1);
        expected.setPageSize(10);
        verify(noteService).search(expected);
    }

    @Test
    void searchShouldRejectNonPositiveCourseIdBeforeCallingService() throws Exception {
        mvc.perform(get("/api/note/search")
                        .param("keyword", "TCP")
                        .param("courseId", "0"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(0))
                .andExpect(jsonPath("$.message").value(COURSE_ID_INVALID));

        verifyNoInteractions(noteService);
    }

    @Test
    void listAndSearchShouldRejectOversizedOrInvalidSort() throws Exception {
        mvc.perform(get("/api/note")
                        .param("sort", "123456789012345678901"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(0))
                .andExpect(jsonPath("$.message").value(NOTE_SORT_INVALID));

        verifyNoInteractions(noteService);

        when(noteService.search(any(NoteSearchQueryParam.class)))
                .thenThrow(new BusinessException(NOTE_SORT_INVALID));

        mvc.perform(get("/api/note/search")
                        .param("keyword", "TCP")
                        .param("sort", "views"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(0))
                .andExpect(jsonPath("$.message").value(NOTE_SORT_INVALID));
    }
}
