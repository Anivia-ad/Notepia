package org.backend.controller;

import jakarta.validation.Valid;
import lombok.extern.slf4j.Slf4j;
import org.backend.dto.NoteCreateRequest;
import org.backend.dto.NotePageQueryParam;
import org.backend.dto.NoteUpdateRequest;
import org.backend.entity.Result;
import org.backend.service.NoteService;
import org.backend.vo.NoteCreateResponse;
import org.backend.vo.NoteDetailVO;
import org.backend.vo.NoteListItemVO;
import org.backend.vo.NoteSearchItemVO;
import org.backend.vo.PageResult;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

import java.util.List;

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

    @GetMapping("/search-index")
    public Result searchIndex() {
        log.info("查询顶部搜索索引");
        List<NoteSearchItemVO> notes = noteService.searchIndex();
        return Result.success(notes);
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

    /**
     * 笔记回显
     *
     * @param id
     * @return
     */
    @GetMapping("/{id}/edit")
    public Result editDetail(@PathVariable Integer id) {
        log.info("查询笔记编辑详情(笔记回显)：{}", id);
        NoteDetailVO noteDetailVO = noteService.editDetail(id);
        return Result.success(noteDetailVO);
    }

    /**
     * 更新用户自己的笔记内容
     *
     * @param id
     * @param request
     * @return
     */
    @PutMapping("/{id}")
    public Result update(@PathVariable Integer id, @Valid @RequestBody NoteUpdateRequest request) {
        log.info("编辑笔记：id={}, title={}, courseId={}", id, request.getTitle(), request.getCourseId());
        noteService.update(id, request);
        return Result.success();
    }

}
