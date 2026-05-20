package org.backend.controller.admin;

import lombok.extern.slf4j.Slf4j;
import org.backend.entity.Result;
import org.backend.service.CommentService;
import org.backend.vo.AdminCommentItemVO;
import org.backend.vo.PageResult;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@Slf4j
@RestController
@RequestMapping("/api/admin/comment")
public class AdminCommentController {
    @Autowired
    private CommentService commentService;

    @GetMapping("/note-titles")
    public Result<List<String>> listNoteTitles() {
        log.info("管理员查询评论笔记标题选项");
        return Result.success(commentService.listAdminCommentNoteTitles());
    }

    @GetMapping
    public Result<PageResult<AdminCommentItemVO>> list(
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer pageSize,
            @RequestParam(required = false) String noteTitle
    ) {
        log.info("管理员查询评论列表: page = {}, pageSize = {}, noteTitle = {}", page, pageSize, noteTitle);
        return Result.success(commentService.adminCommentList(page, pageSize, noteTitle));
    }

    @DeleteMapping("/{id}")
    public Result<Void> delete(@PathVariable Integer id) {
        log.info("管理员删除评论, id = {}", id);
        commentService.adminDelete(id);
        return Result.success();
    }
}
