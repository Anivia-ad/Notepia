package org.backend.controller;

import static org.backend.constant.MessageConstant.*;

import jakarta.validation.constraints.Positive;
import lombok.extern.slf4j.Slf4j;
import org.backend.entity.Result;
import org.backend.service.CommentService;
import org.backend.vo.CommentItemVO;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@Slf4j
@Validated
@RestController
@RequestMapping("/api")
public class CommentController {

    @Autowired
    private CommentService commentService;

    @GetMapping("/note/{noteId}/comments")
    public Result listByNoteId(@PathVariable @Positive(message = NOTE_ID_INVALID) Integer noteId) {
        log.info("查询笔记评论列表： noteId = {}", noteId);
        List<CommentItemVO> comments = commentService.listByNoteId(noteId);
        return Result.success(comments);
    }

}
