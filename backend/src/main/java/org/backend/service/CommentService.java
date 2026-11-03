package org.backend.service;

import jakarta.validation.Valid;
import org.backend.dto.CommentCreateRequest;
import org.backend.vo.AdminCommentItemVO;
import org.backend.vo.CommentItemVO;
import org.backend.vo.PageResult;

import java.util.List;

public interface CommentService {
    List<CommentItemVO> listByNoteId(Integer noteId);

    CommentItemVO create(@Valid CommentCreateRequest request);

    PageResult<AdminCommentItemVO> adminCommentList(Integer page, Integer pageSize, String noteTitle);

    List<String> listAdminCommentNoteTitles();

    void adminDelete(Integer id);
}
