package org.backend.controller;

import lombok.extern.slf4j.Slf4j;
import org.backend.dto.NotePageQueryParam;
import org.backend.dto.NoteSearchQueryParam;
import org.backend.entity.Result;
import org.backend.service.NoteService;
import org.backend.vo.NoteDetailVO;
import org.backend.vo.NoteListItemVO;
import org.backend.vo.NoteSearchItemVO;
import org.backend.vo.PageResult;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@Slf4j
@RestController
@RequestMapping("/api/note")
public class NoteController {

    private static final String NOTE_LIST_CACHE_KEY_PREFIX = "note:list:";

    @Autowired
    private NoteService noteService;

    @Autowired
    private RedisTemplate<String, Object> redisTemplate;

    @GetMapping
    public Result list(NotePageQueryParam queryParam) {
        log.info("分页查询笔记列表：{}", queryParam);

        String cacheKey = buildNoteListCacheKey(queryParam);
        PageResult<NoteListItemVO> noteCache = (PageResult<NoteListItemVO>) redisTemplate.opsForValue().get(cacheKey);
        if (noteCache != null) {
            log.info("Redis 缓冲命中，KEY= {}", cacheKey);
            return Result.success(noteCache);
        }

        PageResult<NoteListItemVO> pageResult = noteService.list(queryParam);

        redisTemplate.opsForValue().set(cacheKey, pageResult);
        log.info("写入Redis缓存：KEY: {}", cacheKey);
        return Result.success(pageResult);
    }

    @GetMapping("/search")
    public Result search(NoteSearchQueryParam queryParam) {
        log.info("分页搜索笔记：{}", queryParam);
        PageResult<NoteSearchItemVO> pageResult = noteService.search(queryParam);
        return Result.success(pageResult);
    }

    @GetMapping("/{id}")
    public Result detail(@PathVariable Integer id) {
        log.info("查询笔记详情：{}", id);
        NoteDetailVO noteDetail = noteService.detailWithCache(id);
        return Result.success(noteDetail);
    }

    private String buildNoteListCacheKey(NotePageQueryParam queryParam) {
        int page = queryParam.getPage() == null || queryParam.getPage() < 1 ? 1 : queryParam.getPage();
        int pageSize = queryParam.getPageSize() == null || queryParam.getPageSize() < 1
                ? 10
                : Math.min(queryParam.getPageSize(), 50);
        String courseId = queryParam.getCourseId() == null ? "null" : String.valueOf(queryParam.getCourseId());
        String username = queryParam.getUsername() == null ? "null" : queryParam.getUsername().trim();

        return NOTE_LIST_CACHE_KEY_PREFIX
                + "page:" + page
                + ":pageSize:" + pageSize
                + ":courseId:" + courseId
                + ":username:" + username;
    }
}
