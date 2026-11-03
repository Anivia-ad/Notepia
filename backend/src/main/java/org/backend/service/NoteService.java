package org.backend.service;

import jakarta.validation.Valid;
import org.backend.dto.NoteCreateRequest;
import org.backend.dto.NotePageQueryParam;
import org.backend.dto.NoteSearchQueryParam;
import org.backend.dto.NoteUpdateRequest;
import org.backend.vo.NoteCreateResponse;
import org.backend.vo.NoteDetailVO;
import org.backend.vo.NoteListItemVO;
import org.backend.vo.NoteSearchItemVO;
import org.backend.vo.PageResult;
import org.backend.vo.CourseCollectionVO;

import java.util.List;

public interface NoteService {
    PageResult<NoteListItemVO> list(NotePageQueryParam queryParam);

    PageResult<NoteSearchItemVO> search(NoteSearchQueryParam queryParam);

    NoteDetailVO detail(Integer id);

    NoteCreateResponse create(@Valid NoteCreateRequest request);

    void update(Integer id, @Valid NoteUpdateRequest request);

    NoteDetailVO editDetail(Integer id);

    void delete(Integer id);

    /**
     * 获取用户按课程分组的笔记合集
     */
    List<CourseCollectionVO> getUserCollections();

    void adminDelete(Integer id);
}
