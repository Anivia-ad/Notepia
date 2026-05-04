package org.backend.controller;

import jakarta.validation.Valid;
import lombok.extern.slf4j.Slf4j;
import org.backend.dto.CommentCreateRequest;
import org.backend.entity.Result;
import org.backend.service.CommentService;
import org.backend.vo.CommentItemVO;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@Slf4j
@RestController
@RequestMapping("/api")
public class CommentController {

    @Autowired
    private CommentService commentService;

    @GetMapping("/note/{noteId}/comments")
    public Result listByNoteId(@PathVariable Integer noteId) {
        log.info("查询笔记评论列表： noteId = {}", noteId);
        List<CommentItemVO> comments = commentService.listByNoteId(noteId);
        return Result.success(comments);
    }

    @PostMapping("/comments")
    public Result create(@Valid @RequestBody CommentCreateRequest request) {
        log.info("发表评论： noteId = {}", request.getNoteId());
        CommentItemVO comment = commentService.create(request);
        return Result.success(comment);
    }
}
