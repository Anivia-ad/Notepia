package org.backend.service.impl;

import cn.hutool.core.util.ObjectUtil;
import cn.hutool.core.util.StrUtil;
import com.github.pagehelper.Page;
import com.github.pagehelper.PageHelper;
import org.backend.dto.CommentCreateRequest;
import org.backend.entity.Comment;
import org.backend.exception.BusinessException;
import org.backend.mapper.CommentMapper;
import org.backend.mapper.NoteMapper;
import org.backend.service.CommentService;
import org.backend.service.ContentComplianceService;
import org.backend.service.NoteBloomFilterService;
import org.backend.utils.UserContextHolder;
import org.backend.vo.AdminCommentItemVO;
import org.backend.vo.CommentItemVO;
import org.backend.vo.PageResult;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.cache.Cache;
import org.springframework.cache.CacheManager;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.cache.annotation.Caching;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

import static org.backend.constant.MessageConstant.*;

@Service
public class CommentServiceImpl implements CommentService {

    @Autowired
    private CommentMapper commentMapper;

    @Autowired
    private NoteMapper noteMapper;

    @Autowired
    private CacheManager cacheManager;

    @Autowired
    private ContentComplianceService contentComplianceService;

    @Autowired(required = false)
    private NoteBloomFilterService noteBloomFilterService;

    @Autowired(required = false)
    private NoteCacheService noteCacheService;

    @Override
    public List<CommentItemVO> listByNoteId(Integer noteId) {
        validatePositiveId(noteId, NOTE_NOT_FOUND);

        if (noteBloomFilterService != null && !noteBloomFilterService.mightContain(noteId)) {
            throw new BusinessException(NOTE_NOT_FOUND);
        }

        if (noteCacheService != null) {
            return noteCacheService.listCommentsByNoteId(noteId);
        }

        Integer noteAuthorId = noteMapper.selectUserIdById(noteId);
        if (ObjectUtil.isNull(noteAuthorId)) {
            throw new BusinessException(NOTE_NOT_FOUND);
        }
        return commentMapper.selectByNoteId(noteId);
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    @Caching(evict = {
            @CacheEvict(cacheNames = "note:comments", key = "'noteId:' + #request.noteId"),
            @CacheEvict(cacheNames = "adminStats", allEntries = true),
            @CacheEvict(cacheNames = "admin:comment:list", allEntries = true),
            @CacheEvict(cacheNames = "admin:comment:noteTitles", allEntries = true)
    })
    public CommentItemVO create(CommentCreateRequest request) {
        Integer userId = requireCurrentUserId();
        Integer noteId = request.getNoteId();

        validatePositiveId(noteId, NOTE_NOT_FOUND);

        Integer noteAuthorId = noteMapper.selectUserIdById(noteId);
        if (ObjectUtil.isNull(noteAuthorId)) {
            throw new BusinessException(NOTE_NOT_FOUND);
        }

        String content = StrUtil.trim(request.getContent());
        if (StrUtil.isBlank(content)) {
            throw new BusinessException(COMMENT_CONTENT_EMPTY);
        }

        contentComplianceService.validate(content);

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
            throw new BusinessException(COMMENT_CREATE_FAILED);
        }

        CommentItemVO createdComment = commentMapper.selectItemById(comment.getId());
        if (ObjectUtil.isNull(createdComment)) {
            throw new BusinessException(COMMENT_CREATE_FAILED);
        }

        return createdComment;
    }

    @Override
    @Cacheable(
            cacheNames = "admin:comment:list",
            key = "'page:' + (#page == null || #page < 1 ? 1 : #page) + ':pageSize:' + (#pageSize == null || #pageSize < 1 ? 10 : (#pageSize > 50 ? 50 : #pageSize)) + ':noteTitle:' + (#noteTitle == null ? '' : #noteTitle.trim())"
    )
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
    @Cacheable(cacheNames = "admin:comment:noteTitles", key = "'all'")
    public List<String> listAdminCommentNoteTitles() {
        return commentMapper.selectAdminNoteTitles();
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    @Caching(evict = {
            @CacheEvict(cacheNames = "adminStats", allEntries = true),
            @CacheEvict(cacheNames = "admin:comment:list", allEntries = true),
            @CacheEvict(cacheNames = "admin:comment:noteTitles", allEntries = true)
    })
    public void adminDelete(Integer id) {
        validatePositiveId(id, COMMENT_NOT_FOUND);
        Integer noteId = commentMapper.selectNoteIdById(id);

        if (commentMapper.countById(id) == 0) {
            throw new BusinessException(COMMENT_NOT_FOUND);
        }

        int affectedRows = commentMapper.deleteById(id);
        if (affectedRows == 0) {
            throw new BusinessException(COMMENT_DELETE_FAILED);
        }

        evictNoteCommentsCache(noteId);
    }

    private void evictNoteCommentsCache(Integer noteId) {
        Cache cache = cacheManager.getCache("note:comments");
        if (cache != null && noteId != null) {
            cache.evict("noteId:" + noteId);
        }
    }

    private Integer requireCurrentUserId() {
        Integer userId = UserContextHolder.getUserId();
        if (ObjectUtil.isNull(userId)) {
            throw new BusinessException(USER_NOT_LOGIN);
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
