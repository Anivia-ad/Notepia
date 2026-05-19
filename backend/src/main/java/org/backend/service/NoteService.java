package org.backend.service;

import jakarta.validation.Valid;
import org.backend.dto.NoteCreateRequest;
import org.backend.dto.NotePageQueryParam;
import org.backend.dto.NoteSearchQueryParam;
import org.backend.dto.NoteUpdateRequest;
import org.backend.vo.*;

import java.util.List;

public interface NoteService {
    PageResult<NoteListItemVO> list(NotePageQueryParam queryParam);

    PageResult<NoteSearchItemVO> search(NoteSearchQueryParam queryParam);

    NoteCreateResponse create(@Valid NoteCreateRequest request);

    void update(Integer id, @Valid NoteUpdateRequest request);

    NoteDetailVO editDetail(Integer id);

    void delete(Integer id);

    /**
     * 获取用户按课程分组的笔记合集
     */
    List<CourseCollectionVO> getUserCollections();

    void adminDelete(Integer id);

    NoteDetailVO detailWithCache(Integer id);
}
