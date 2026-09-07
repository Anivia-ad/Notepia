package org.backend.controller.admin;

import static org.backend.constant.MessageConstant.*;

/**
 * 管理员接口测试控制器，用于验证后台权限拦截效果。
 */

import jakarta.validation.constraints.Positive;
import lombok.extern.slf4j.Slf4j;
import org.backend.entity.Result;
import org.backend.service.NoteService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Validated
@RequestMapping("/api/admin/note")
@Slf4j
public class AdminNoteController {

    @Autowired
    private NoteService noteService;

    @DeleteMapping("/{id}")
    public Result delete(@PathVariable @Positive(message = NOTE_ID_INVALID) Integer id) {
        log.info("管理员删除笔记，id = {}", id);
        noteService.adminDelete(id);
        return Result.success();
    }
}
