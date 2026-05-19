package org.backend.controller;

import lombok.extern.slf4j.Slf4j;
import org.backend.entity.Result;
import org.backend.service.CommentService;
import org.backend.vo.CommentItemVO;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@Slf4j
@RestController
@RequestMapping("/api")
public class CommentController {

    @Autowired
    private CommentService commentService;

    private static final String COMMENT_CACHE_KEY_PREFIX = "note:comments:";

    @Autowired
    private RedisTemplate<String, Object> redisTemplate;

    @GetMapping("/note/{noteId}/comments")
    public Result listByNoteId(@PathVariable Integer noteId) {
        log.info("查询笔记评论列表： noteId = {}", noteId);

        String cacheKey = COMMENT_CACHE_KEY_PREFIX + noteId;
        List<CommentItemVO> cache = (List<CommentItemVO>) redisTemplate.opsForValue().get(cacheKey);

        if (cache != null) {
            log.info("命中评论列表缓存，KEY={}", cacheKey);
            return Result.success(cache);
        }

        List<CommentItemVO> comments = commentService.listByNoteId(noteId);
        redisTemplate.opsForValue().set(cacheKey, comments);
        return Result.success(comments);
    }

}
