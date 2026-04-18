package org.backend.controller;

import jakarta.validation.Valid;
import lombok.extern.slf4j.Slf4j;
import org.backend.dto.NoteCreateRequest;
import org.backend.dto.NotePageQueryParam;
import org.backend.entity.Result;
import org.backend.service.NoteService;
import org.backend.vo.NoteCreateResponse;
import org.backend.vo.NoteDetailVO;
import org.backend.vo.NoteListItemVO;
import org.backend.vo.PageResult;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

@Slf4j
@RestController
@RequestMapping("/api/note")
public class NoteController {

    @Autowired
    private NoteService noteService;

    @GetMapping
    public Result list(NotePageQueryParam queryParam) {
        log.info("分页查询笔记列表：{}", queryParam);

        PageResult<NoteListItemVO> pageResult = noteService.list(queryParam);
        return Result.success(pageResult);
    }

    @GetMapping("/{id}")
    public Result detail(@PathVariable Integer id) {
        log.info("查询笔记详情：{}", id);
        NoteDetailVO noteDetail = noteService.detail(id);
        return Result.success(noteDetail);
    }

    @PostMapping
    public Result create(@Valid @RequestBody NoteCreateRequest request) {
        log.info("发布笔记：title={}, courseId={}", request.getTitle(), request.getCourseId());
        NoteCreateResponse response = noteService.create(request);
        return Result.success(response);
    }
}
