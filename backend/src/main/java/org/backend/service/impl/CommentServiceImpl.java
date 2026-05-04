package org.backend.service.impl;

import cn.hutool.core.util.ObjectUtil;
import cn.hutool.core.util.StrUtil;
import org.backend.dto.CommentCreateRequest;
import org.backend.entity.Comment;
import org.backend.exception.BusinessException;
import org.backend.mapper.CommentMapper;
import org.backend.mapper.NoteMapper;
import org.backend.service.CommentService;
import org.backend.utils.UserContextHolder;
import org.backend.vo.CommentItemVO;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

@Service
public class CommentServiceImpl implements CommentService {

    @Autowired
    private CommentMapper commentMapper;

    @Autowired
    private NoteMapper noteMapper;

    @Override
    public List<CommentItemVO> listByNoteId(Integer noteId) {
        validatePositiveId(noteId, "笔记不存在");

        Integer noteAuthorId = noteMapper.selectUserIdById(noteId);
        if (ObjectUtil.isNull(noteAuthorId)) {
            throw new BusinessException("笔记不存在");
        }
        return commentMapper.selectByNoteId(noteId);
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public CommentItemVO create(CommentCreateRequest request) {
        Integer userId = requireCurrentUserId();
        Integer noteId = request.getNoteId();

        validatePositiveId(noteId, "笔记不存在");

        Integer noteAuthorId = noteMapper.selectUserIdById(noteId);
        if (ObjectUtil.isNull(noteAuthorId)) {
            throw new BusinessException("笔记不存在");
        }

        String content = StrUtil.trim(request.getContent());
        if (StrUtil.isBlank(content)) {
            throw new BusinessException("评论内容不能为空");
        }

        LocalDateTime now = LocalDateTime.now();

        Comment comment = Comment.builder()
                .noteId(noteId)
                .userId(userId)
                .content(content)
                .createTime(now)
                .updateTime(now)
                .build();

        int affectedRows = commentMapper.insert(comment);
        if (affectedRows == 0 || comment.getId() == null) {
            throw new BusinessException("发表评论失败");
        }

        CommentItemVO createdComment = commentMapper.selectItemById(comment.getId());
        if (ObjectUtil.isNull(createdComment)) {
            throw new BusinessException("发表评论失败");
        }

        return createdComment;
    }

    private Integer requireCurrentUserId() {
        Integer userId = UserContextHolder.getUserId();
        if (ObjectUtil.isNull(userId)) {
            throw new BusinessException("未登录");
        }

        return userId;
    }

    private void validatePositiveId(Integer id, String message) {
        if (ObjectUtil.isNull(id) || id < 1) {
            throw new BusinessException(message);
        }
    }
}
