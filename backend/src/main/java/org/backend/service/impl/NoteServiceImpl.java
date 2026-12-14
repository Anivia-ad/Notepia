package org.backend.service.impl;

import cn.hutool.core.util.ObjectUtil;
import cn.hutool.core.util.StrUtil;
import org.backend.dto.NoteCreateRequest;
import org.backend.dto.NotePageQueryParam;
import org.backend.dto.NoteSearchQueryParam;
import org.backend.dto.NoteUpdateRequest;
import org.backend.entity.Note;
import org.backend.exception.BusinessException;
import org.backend.mapper.*;
import org.backend.service.ContentComplianceService;
import org.backend.service.NoteBloomFilterService;
import org.backend.service.NoteService;
import org.backend.utils.UserContextHolder;
import org.backend.vo.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.cache.annotation.Caching;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

import static org.backend.constant.MessageConstant.*;

/**
 * 笔记业务服务实现。
 */

@Service
public class NoteServiceImpl implements NoteService {

    @Autowired
    private NoteMapper noteMapper;

    @Autowired
    private CourseMapper courseMapper;

    @Autowired
    private CommentMapper commentMapper;

    @Autowired
    private AiChatMessageMapper aiChatMessageMapper;

    @Autowired
    private AiChatSessionMapper aiChatSessionMapper;

    @Autowired
    private NoteCacheService noteCacheService;

    @Autowired
    private ContentComplianceService contentComplianceService;

    @Autowired(required = false)
    private NoteBloomFilterService noteBloomFilterService;

    @Override
    public PageResult<NoteListItemVO> list(NotePageQueryParam queryParam) {
        // 先规范化原始查询参数，避免等价请求生成不同的分页缓存 key。
        int page = normalizePage(queryParam.getPage());
        int pageSize = normalizePageSize(queryParam.getPageSize());
        String username = StrUtil.trim(queryParam.getUsername());
        String sort = normalizeSort(queryParam.getSort());

        // 通过独立 Bean 调用缓存方法，确保 @Cacheable 经过 Spring AOP 代理生效。
        return noteCacheService.list(
                queryParam.getCourseId(),
                username,
                sort,
                page,
                pageSize
        );
    }

    @Override
    public PageResult<NoteSearchItemVO> search(NoteSearchQueryParam queryParam) {
        String keyword = StrUtil.trim(queryParam.getKeyword());
        String sort = normalizeSort(queryParam.getSort());
        if (StrUtil.isBlank(keyword)) {
            return new PageResult<>(0L, List.of());
        }

        int page = normalizePage(queryParam.getPage());
        int pageSize = normalizeSearchPageSize(queryParam.getPageSize());

        return noteCacheService.search(keyword, queryParam.getCourseId(), sort, page, pageSize);
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public NoteDetailVO detail(Integer id) {
        validatePositiveId(id, NOTE_NOT_FOUND);

        int affectedRows = noteMapper.incrementViewCount(id);
        if (affectedRows == 0) {
            throw new BusinessException(NOTE_NOT_FOUND);
        }

        NoteDetailVO noteDetail = noteMapper.selectById(id);

        if (noteDetail == null) {
            throw new BusinessException(NOTE_NOT_FOUND);
        }

        return noteDetail;
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    @Caching(evict = {
            @CacheEvict(cacheNames = "course", allEntries = true),
            @CacheEvict(cacheNames = "note:list", allEntries = true),
            @CacheEvict(cacheNames = "note:search", allEntries = true),
            @CacheEvict(cacheNames = "adminStats", allEntries = true),
            @CacheEvict(cacheNames = "user:stats", allEntries = true),
            @CacheEvict(cacheNames = "user:notes", allEntries = true),
            @CacheEvict(cacheNames = "user:collections", allEntries = true)
    })
    public NoteCreateResponse create(NoteCreateRequest request) {
        Integer userId = requireCurrentUserId();

        if (courseMapper.countById(request.getCourseId()) == 0) {
            throw new BusinessException(COURSE_NOT_FOUND);
        }

        contentComplianceService.validate(request.getTitle());
        contentComplianceService.validate(request.getContent());

        LocalDateTime now = LocalDateTime.now();

        Note note = Note.builder()
                .title(StrUtil.trim(request.getTitle()))
                .content(request.getContent())
                .userId(userId)
                .courseId(request.getCourseId())
                .viewCount(0)
                .createTime(now)
                .updateTime(now)
                .build();

        int affectedRows = noteMapper.insert(note);

        if (affectedRows == 0 || note.getId() == null) {
            throw new BusinessException(NOTE_CREATE_FAILED);
        }
        if (noteBloomFilterService != null) {
            noteBloomFilterService.add(note.getId());
        }

        return new NoteCreateResponse(note.getId());
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    @Caching(evict = {
            @CacheEvict(cacheNames = "course", allEntries = true),
            @CacheEvict(cacheNames = "note:list", allEntries = true),
            @CacheEvict(cacheNames = "note:search", allEntries = true),
            @CacheEvict(cacheNames = "adminStats", allEntries = true),
            @CacheEvict(cacheNames = "user:stats", allEntries = true),
            @CacheEvict(cacheNames = "user:notes", allEntries = true),
            @CacheEvict(cacheNames = "user:collections", allEntries = true),
            @CacheEvict(cacheNames = "admin:comment:list", allEntries = true),
            @CacheEvict(cacheNames = "admin:comment:noteTitles", allEntries = true)
    })
    public void update(Integer id, NoteUpdateRequest request) {
        validatePositiveId(id, NOTE_NOT_FOUND);
        Integer currentUserId = requireCurrentUserId();

        Integer noteAuthorId = noteMapper.selectUserIdById(id);

        if (ObjectUtil.isNull(noteAuthorId)) {
            throw new BusinessException(NOTE_NOT_FOUND);
        }

        if (!currentUserId.equals(noteAuthorId)) {
            throw new BusinessException(NOTE_EDIT_FORBIDDEN);
        }

        if (courseMapper.countById(request.getCourseId()) == 0) {
            throw new BusinessException(COURSE_NOT_FOUND);
        }

        contentComplianceService.validate(request.getTitle());
        contentComplianceService.validate(request.getContent());

        Note note = Note.builder()
                .id(id)
                .title(StrUtil.trim(request.getTitle()))
                .content(request.getContent())
                .courseId(request.getCourseId())
                .updateTime(LocalDateTime.now())
                .build();

        int affectedRows = noteMapper.update(note);
        if (affectedRows == 0) {
            throw new BusinessException(NOTE_UPDATE_FAILED);
        }
    }

    @Override
    public NoteDetailVO editDetail(Integer id) {
        validatePositiveId(id, NOTE_NOT_FOUND);
        Integer currentUserId = requireCurrentUserId();

        NoteDetailVO noteDetail = noteMapper.selectById(id);
        if (ObjectUtil.isNull(noteDetail)) {
            throw new BusinessException(NOTE_NOT_FOUND);
        }

        if (!currentUserId.equals(noteDetail.getUserId())) {
            throw new BusinessException(NOTE_EDIT_FORBIDDEN);
        }

        return noteDetail;
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    @Caching(evict = {
            @CacheEvict(cacheNames = "course", allEntries = true),
            @CacheEvict(cacheNames = "note:list", allEntries = true),
            @CacheEvict(cacheNames = "note:search", allEntries = true),
            @CacheEvict(cacheNames = "note:comments", key = "'noteId:' + #id"),
            @CacheEvict(cacheNames = "adminStats", allEntries = true),
            @CacheEvict(cacheNames = "user:stats", allEntries = true),
            @CacheEvict(cacheNames = "user:notes", allEntries = true),
            @CacheEvict(cacheNames = "user:collections", allEntries = true),
            @CacheEvict(cacheNames = "admin:comment:list", allEntries = true),
            @CacheEvict(cacheNames = "admin:comment:noteTitles", allEntries = true)
    })
    public void delete(Integer id) {
        validatePositiveId(id, NOTE_NOT_FOUND);
        Integer currentUserId = requireCurrentUserId();

        Integer noteAuthorId = noteMapper.selectUserIdById(id);
        if (ObjectUtil.isNull(noteAuthorId)) {
            throw new BusinessException(NOTE_NOT_FOUND);
        }

        if (!currentUserId.equals(noteAuthorId)) {
            throw new BusinessException(NOTE_DELETE_FORBIDDEN);
        }

        deleteNoteRelations(id);

        int affectedRows = noteMapper.deleteById(id);
        if (affectedRows == 0) {
            throw new BusinessException(NOTE_DELETE_FAILED);
        }
    }

    @Override
    @Cacheable(cacheNames = "user:collections", key = "'userId:' + T(org.backend.utils.UserContextHolder).getUserId()")
    public List<CourseCollectionVO> getUserCollections() {
        return noteMapper.getCollectionsByUserId(requireCurrentUserId());
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    @Caching(evict = {
            @CacheEvict(cacheNames = "course", allEntries = true),
            @CacheEvict(cacheNames = "note:list", allEntries = true),
            @CacheEvict(cacheNames = "note:search", allEntries = true),
            @CacheEvict(cacheNames = "note:comments", key = "'noteId:' + #id"),
            @CacheEvict(cacheNames = "adminStats", allEntries = true),
            @CacheEvict(cacheNames = "user:stats", allEntries = true),
            @CacheEvict(cacheNames = "user:notes", allEntries = true),
            @CacheEvict(cacheNames = "user:collections", allEntries = true),
            @CacheEvict(cacheNames = "admin:comment:list", allEntries = true),
            @CacheEvict(cacheNames = "admin:comment:noteTitles", allEntries = true)
    })
    public void adminDelete(Integer id) {
        validatePositiveId(id, NOTE_NOT_FOUND);

        Integer noteAuthorId = noteMapper.selectUserIdById(id);
        if (ObjectUtil.isNull(noteAuthorId)) {
            throw new BusinessException(NOTE_NOT_FOUND);
        }

        deleteNoteRelations(id);

        int affectedRows = noteMapper.deleteById(id);
        if (affectedRows == 0) {
            throw new BusinessException(NOTE_DELETE_FAILED);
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

    private void deleteNoteRelations(Integer id) {
        aiChatMessageMapper.deleteByNoteId(id);
        aiChatSessionMapper.deleteByNoteId(id);
        commentMapper.deleteByNoteId(id);
    }

    private String normalizeSort(String sort) {
        String trimmed = StrUtil.trim(sort);
        if (StrUtil.isBlank(trimmed)) {
            return "latest";
        }

        String normalized = trimmed.toLowerCase();
        if ("latest".equals(normalized) || "popular".equals(normalized)) {
            return normalized;
        }
        throw new BusinessException(NOTE_SORT_INVALID);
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

    private int normalizeSearchPageSize(Integer pageSize) {
        if (pageSize == null || pageSize < 1) {
            return 6;
        }

        return Math.min(pageSize, 50);
    }
}
