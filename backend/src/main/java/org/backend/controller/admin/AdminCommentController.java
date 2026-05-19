package org.backend.controller.admin;

import lombok.extern.slf4j.Slf4j;
import org.backend.entity.Result;
import org.backend.service.CommentService;
import org.backend.vo.AdminCommentItemVO;
import org.backend.vo.PageResult;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@Slf4j
@RestController
@RequestMapping("/api/admin/comment")
public class AdminCommentController {
    @Autowired
    private CommentService commentService;

    @Autowired
    private RedisTemplate<String, Object> redisTemplate;

    private static final String ADMIN_COMMENT_NOTE_TITLES_CACHE_KEY = "admin:comment:noteTitles";

    @GetMapping("/note-titles")
    public Result<List<String>> listNoteTitles() {
        log.info("管理员查询评论笔记标题选项");
        List<String> cache = (List<String>) redisTemplate.opsForValue().get(ADMIN_COMMENT_NOTE_TITLES_CACHE_KEY);

        if (cache != null) {
            return Result.success(cache);
        }

        List<String> list = commentService.listAdminCommentNoteTitles();

        redisTemplate.opsForValue().set(ADMIN_COMMENT_NOTE_TITLES_CACHE_KEY, list);
        log.info("写入后台评论笔记标题缓存，KEY={}", ADMIN_COMMENT_NOTE_TITLES_CACHE_KEY);
        return Result.success(list);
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
