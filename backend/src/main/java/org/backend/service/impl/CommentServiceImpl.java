package org.backend.service.impl;

import cn.hutool.core.util.ObjectUtil;
import cn.hutool.core.util.StrUtil;
import com.github.pagehelper.Page;
import com.github.pagehelper.PageHelper;
import lombok.extern.slf4j.Slf4j;
import org.backend.dto.CommentCreateRequest;
import org.backend.entity.Comment;
import org.backend.exception.BusinessException;
import org.backend.mapper.CommentMapper;
import org.backend.mapper.NoteMapper;
import org.backend.service.CommentService;
import org.backend.utils.UserContextHolder;
import org.backend.vo.AdminCommentItemVO;
import org.backend.vo.CommentItemVO;
import org.backend.vo.PageResult;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

@Slf4j
@Service
public class CommentServiceImpl implements CommentService {

    @Autowired
    private CommentMapper commentMapper;

    @Autowired
    private NoteMapper noteMapper;

    @Autowired
    private RedisTemplate<String, Object> redisTemplate;

    private static final String COMMENT_CACHE_KEY_PREFIX = "note:comments:";
    private static final String ADMIN_COMMENT_NOTE_TITLES_CACHE_KEY = "admin:comment:noteTitles";
    private static final String ADMIN_STATS_CACHE_KEY = "admin:stats";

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

        cleanCommentCache(noteId);
        cleanAdminCommentNoteTitlesCache();
        cleanAdminStatsCache();
        return createdComment;
    }

    @Override
    public PageResult<AdminCommentItemVO> adminCommentList(Integer page, Integer pageSize, String noteTitle) {
        int normalizedPage = normalizePage(page);
        int normalizedPageSize = normalizePageSize(pageSize);
        String normalizedNoteTitle = StrUtil.trim(noteTitle);

        PageHelper.startPage(normalizedPage, normalizedPageSize);
        List<AdminCommentItemVO> comments = commentMapper.selectAdminPage(
                StrUtil.isBlank(normalizedNoteTitle) ? null : normalizedNoteTitle
        );

        Page<AdminCommentItemVO> p = (Page<AdminCommentItemVO>) comments;
        return new PageResult<>(p.getTotal(), p.getResult());
    }

    @Override
    public List<String> listAdminCommentNoteTitles() {
        return commentMapper.selectAdminNoteTitles();
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public void adminDelete(Integer id) {
        validatePositiveId(id, "评论不存在");
        Integer noteId = commentMapper.selectNoteIdById(id);

        if (commentMapper.countById(id) == 0) {
            throw new BusinessException("评论不存在");
        }

        int affectedRows = commentMapper.deleteById(id);
        if (affectedRows == 0) {
            throw new BusinessException("删除评论失败");
        }

        cleanCommentCache(noteId);
        cleanAdminCommentNoteTitlesCache();
        cleanAdminStatsCache();
    }

    private void cleanCommentCache(Integer noteId) {
        String cacheKey = COMMENT_CACHE_KEY_PREFIX + noteId;
        redisTemplate.delete(cacheKey);
        log.info("清除评论列表缓存，KEY={}", cacheKey);
    }

    private void cleanAdminCommentNoteTitlesCache() {
        redisTemplate.delete(ADMIN_COMMENT_NOTE_TITLES_CACHE_KEY);
        log.info("清除后台评论笔记标题缓存，KEY={}", ADMIN_COMMENT_NOTE_TITLES_CACHE_KEY);
    }

    private void cleanAdminStatsCache() {
        redisTemplate.delete(ADMIN_STATS_CACHE_KEY);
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

    private int normalizePage(Integer page) {
        return page == null || page < 1 ? 1 : page;
    }

    private int normalizePageSize(Integer pageSize) {
        if (pageSize == null || pageSize < 1) {
            return 10;
        }
        return Math.min(pageSize, 50);
    }
}
