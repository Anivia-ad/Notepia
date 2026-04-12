package org.backend.service;

import org.backend.dto.NotePageQueryParam;
import org.backend.vo.NoteListItemVO;
import org.backend.vo.PageResult;

public interface NoteService {
    PageResult<NoteListItemVO> list(NotePageQueryParam queryParam);
}
