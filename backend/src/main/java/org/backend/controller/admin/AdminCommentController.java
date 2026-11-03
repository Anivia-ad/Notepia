package org.backend.controller.admin;

import static org.backend.constant.MessageConstant.*;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Positive;
import lombok.extern.slf4j.Slf4j;
import org.backend.dto.AdminCommentPageQueryParam;
import org.backend.entity.Result;
import org.backend.service.CommentService;
import org.backend.vo.AdminCommentItemVO;
import org.backend.vo.PageResult;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@Slf4j
@Validated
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
    public Result<PageResult<AdminCommentItemVO>> list(@Valid AdminCommentPageQueryParam queryParam) {
        log.info("管理员查询评论列表: {}", queryParam);
        return Result.success(commentService.adminCommentList(
                queryParam.getPage(),
                queryParam.getPageSize(),
                queryParam.getNoteTitle()
        ));
    }

    @DeleteMapping("/{id}")
    public Result<Void> delete(@PathVariable @Positive(message = COMMENT_ID_INVALID) Integer id) {
        log.info("管理员删除评论, id = {}", id);
        commentService.adminDelete(id);
        return Result.success();
    }
}
