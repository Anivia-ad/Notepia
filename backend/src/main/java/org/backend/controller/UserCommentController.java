package org.backend.controller;

import jakarta.validation.Valid;
import lombok.extern.slf4j.Slf4j;
import org.backend.dto.CommentCreateRequest;
import org.backend.entity.Result;
import org.backend.service.CommentService;
import org.backend.vo.CommentItemVO;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@Slf4j
@RestController
@RequestMapping("/api/user/comments")
public class UserCommentController {

    @Autowired
    private CommentService commentService;

    @PostMapping
    public Result<CommentItemVO> create(@Valid @RequestBody CommentCreateRequest request) {
        log.info("发表评论： noteId = {}", request.getNoteId());
        CommentItemVO comment = commentService.create(request);
        return Result.success(comment);
    }
}
