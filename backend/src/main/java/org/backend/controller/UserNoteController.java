package org.backend.controller;

import static org.backend.constant.MessageConstant.*;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Positive;
import lombok.extern.slf4j.Slf4j;
import org.backend.dto.NoteCreateRequest;
import org.backend.dto.NoteUpdateRequest;
import org.backend.entity.Result;
import org.backend.service.NoteService;
import org.backend.vo.CourseCollectionVO;
import org.backend.vo.NoteCreateResponse;
import org.backend.vo.NoteDetailVO;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@Slf4j
@Validated
@RestController
@RequestMapping("/api/user/note")
public class UserNoteController {

    @Autowired
    private NoteService noteService;

    @PostMapping
    public Result<NoteCreateResponse> create(@Valid @RequestBody NoteCreateRequest request) {
        log.info("发布笔记：title={}, courseId={}", request.getTitle(), request.getCourseId());
        NoteCreateResponse response = noteService.create(request);
        return Result.success(response);
    }

    @GetMapping("/{id}/edit")
    public Result<NoteDetailVO> editDetail(@PathVariable @Positive(message = NOTE_ID_INVALID) Integer id) {
        log.info("查询笔记编辑详情(笔记回显)：{}", id);
        NoteDetailVO noteDetailVO = noteService.editDetail(id);
        return Result.success(noteDetailVO);
    }

    @PutMapping("/{id}")
    public Result<Void> update(@PathVariable @Positive(message = NOTE_ID_INVALID) Integer id,
                               @Valid @RequestBody NoteUpdateRequest request) {
        log.info("编辑笔记：id={}, title={}, courseId={}", id, request.getTitle(), request.getCourseId());
        noteService.update(id, request);
        return Result.success();
    }

    @DeleteMapping("/{id}")
    public Result<Void> delete(@PathVariable @Positive(message = NOTE_ID_INVALID) Integer id) {
        log.info("删除笔记：id={}", id);
        noteService.delete(id);
        return Result.success();
    }

    @GetMapping("/collections")
    public Result<List<CourseCollectionVO>> getCollections() {
        log.info("获取用户笔记合集");
        List<CourseCollectionVO> collections = noteService.getUserCollections();
        return Result.success(collections);
    }
}
