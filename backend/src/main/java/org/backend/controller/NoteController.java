package org.backend.controller;

import static org.backend.constant.MessageConstant.*;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Positive;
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
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@Slf4j
@Validated
@RestController
@RequestMapping("/api/note")
public class NoteController {

    @Autowired
    private NoteService noteService;

    @GetMapping
    public Result list(@Valid NotePageQueryParam queryParam) {
        log.info("分页查询笔记列表：{}", queryParam);

        PageResult<NoteListItemVO> pageResult = noteService.list(queryParam);
        return Result.success(pageResult);
    }

    @GetMapping("/search")
    public Result search(@Valid NoteSearchQueryParam queryParam) {
        log.info("分页搜索笔记：{}", queryParam);
        PageResult<NoteSearchItemVO> pageResult = noteService.search(queryParam);
        return Result.success(pageResult);
    }

    @GetMapping("/{id}")
    public Result detail(@PathVariable @Positive(message = NOTE_ID_INVALID) Integer id) {
        log.info("查询笔记详情：{}", id);
        NoteDetailVO noteDetail = noteService.detail(id);
        return Result.success(noteDetail);
    }
}
