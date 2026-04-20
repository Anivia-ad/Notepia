package org.backend.service;

import jakarta.validation.Valid;
import org.backend.dto.NoteCreateRequest;
import org.backend.dto.NotePageQueryParam;
import org.backend.dto.NoteUpdateRequest;
import org.backend.vo.NoteCreateResponse;
import org.backend.vo.NoteDetailVO;
import org.backend.vo.NoteListItemVO;
import org.backend.vo.NoteSearchItemVO;
import org.backend.vo.PageResult;

import java.util.List;

public interface NoteService {
    PageResult<NoteListItemVO> list(NotePageQueryParam queryParam);

    List<NoteSearchItemVO> searchIndex();

    NoteDetailVO detail(Integer id);

    NoteCreateResponse create(@Valid NoteCreateRequest request);

    void update(Integer id, @Valid NoteUpdateRequest request);

    NoteDetailVO editDetail(Integer id);
}
