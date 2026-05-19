package org.backend.service.impl;

import cn.hutool.core.util.ObjectUtil;
import cn.hutool.core.util.StrUtil;
import com.github.pagehelper.Page;
import com.github.pagehelper.PageHelper;
import lombok.extern.slf4j.Slf4j;
import org.backend.dto.NoteCreateRequest;
import org.backend.dto.NotePageQueryParam;
import org.backend.dto.NoteSearchQueryParam;
import org.backend.dto.NoteUpdateRequest;
import org.backend.entity.Note;
import org.backend.exception.BusinessException;
import org.backend.mapper.CourseMapper;
import org.backend.mapper.NoteMapper;
import org.backend.service.NoteService;
import org.backend.utils.UserContextHolder;
import org.backend.vo.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;

/**
 * 笔记业务服务实现。
 */

@Slf4j
@Service
public class NoteServiceImpl implements NoteService {

    private static final String NOTE_LIST_CACHE_KEY_PREFIX = "note:list:";
    private static final String USER_STATS_CACHE_KEY_PREFIX = "user:stats:";
    private static final String ADMIN_STATS_CACHE_KEY = "admin:stats";
    private static final String ADMIN_COMMENT_NOTE_TITLES_CACHE_KEY = "admin:comment:noteTitles";

    @Autowired
    private NoteMapper noteMapper;

    @Autowired
    private CourseMapper courseMapper;

    @Autowired
    private RedisTemplate<String, Object> redisTemplate;
    private static final String NOTE_DETAIL_CACHE_KEY_PREFIX = "note:detail:";

    @Override
    public PageResult<NoteListItemVO> list(NotePageQueryParam queryParam) {
        //1. 设置分页参数
        int page = normalizePage(queryParam.getPage());
        int pageSize = normalizePageSize(queryParam.getPageSize());
        PageHelper.startPage(page, pageSize);

        //2. 执行查询
        String username = StrUtil.trim(queryParam.getUsername());
        List<NoteListItemVO> noteList = noteMapper.list(queryParam.getCourseId(), username);

        //3. 解析查询结果并封装
        Page<NoteListItemVO> p = (Page<NoteListItemVO>) noteList;
        return new PageResult<>(p.getTotal(), p.getResult());
    }

    @Override
    public PageResult<NoteSearchItemVO> search(NoteSearchQueryParam queryParam) {
        String keyword = StrUtil.trim(queryParam.getKeyword());
        if (StrUtil.isBlank(keyword)) {
            return new PageResult<>(0L, List.of());
        }

        int page = normalizePage(queryParam.getPage());
        int pageSize = normalizeSearchPageSize(queryParam.getPageSize());
        PageHelper.startPage(page, pageSize);

        List<NoteSearchItemVO> noteList = noteMapper.search(keyword);
        Page<NoteSearchItemVO> p = (Page<NoteSearchItemVO>) noteList;
        return new PageResult<>(p.getTotal(), p.getResult());
    }


    @Override
    @Transactional(rollbackFor = Exception.class)
    public NoteCreateResponse create(NoteCreateRequest request) {
        Integer userId = requireCurrentUserId();

        if (courseMapper.countById(request.getCourseId()) == 0) {
            throw new BusinessException("课程不存在");
        }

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
            throw new BusinessException("发布笔记失败");
        }

        cleanNoteListCache();
        cleanUserStatsCache(userId);
        cleanAdminStatsCache();
        return new NoteCreateResponse(note.getId());
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public void update(Integer id, NoteUpdateRequest request) {
        validatePositiveId(id, "笔记不存在！");
        Integer currentUserId = requireCurrentUserId();

        Integer noteAuthorId = noteMapper.selectUserIdById(id);

        if (ObjectUtil.isNull(noteAuthorId)) {
            throw new BusinessException("笔记不存在");
        }

        if (!currentUserId.equals(noteAuthorId)) {
            throw new BusinessException("无权限编辑该笔记");
        }

        if (courseMapper.countById(request.getCourseId()) == 0) {
            throw new BusinessException("课程不存在");
        }

        Note note = Note.builder()
                .id(id)
                .title(StrUtil.trim(request.getTitle()))
                .content(request.getContent())
                .courseId(request.getCourseId())
                .updateTime(LocalDateTime.now())
                .build();

        int affectedRows = noteMapper.update(note);
        if (affectedRows == 0) {
            throw new BusinessException("更新笔记失败");
        }

        cleanNoteDetailCache(id);
        cleanNoteListCache();
        cleanAdminCommentNoteTitlesCache();
        cleanAdminStatsCache();
    }

    @Override
    public NoteDetailVO editDetail(Integer id) {
        validatePositiveId(id, "笔记不存在");
        Integer currentUserId = requireCurrentUserId();

        NoteDetailVO noteDetail = noteMapper.selectById(id);
        if (ObjectUtil.isNull(noteDetail)) {
            throw new BusinessException("笔记不存在");
        }

        if (!currentUserId.equals(noteDetail.getUserId())) {
            throw new BusinessException("无权限编辑该笔记");
        }

        return noteDetail;
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public void delete(Integer id) {
        validatePositiveId(id, "笔记不存在");
        Integer currentUserId = requireCurrentUserId();

        Integer noteAuthorId = noteMapper.selectUserIdById(id);
        if (ObjectUtil.isNull(noteAuthorId)) {
            throw new BusinessException("笔记不存在");
        }

        if (!currentUserId.equals(noteAuthorId)) {
            throw new BusinessException("无权限删除该笔记");
        }

        int affectedRows = noteMapper.deleteById(id);
        if (affectedRows == 0) {
            throw new BusinessException("删除笔记失败");
        }

        cleanNoteListCache();
        cleanNoteDetailCache(id);
        cleanUserStatsCache(currentUserId);
        cleanAdminCommentNoteTitlesCache();
        cleanAdminStatsCache();
    }

    @Override
    public List<CourseCollectionVO> getUserCollections() {
        return noteMapper.getCollectionsByUserId(requireCurrentUserId());
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public void adminDelete(Integer id) {
        validatePositiveId(id, "笔记不存在");

        Integer noteAuthorId = noteMapper.selectUserIdById(id);
        if (ObjectUtil.isNull(noteAuthorId)) {
            throw new BusinessException("笔记不存在");
        }

        int affectedRows = noteMapper.deleteById(id);
        if (affectedRows == 0) {
            throw new BusinessException("删除笔记失败");
        }

        cleanNoteListCache();
        cleanNoteDetailCache(id);
        cleanUserStatsCache(noteAuthorId);
        cleanAdminCommentNoteTitlesCache();
        cleanAdminStatsCache();
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public NoteDetailVO detailWithCache(Integer id) {
        validatePositiveId(id, "笔记不存在");

        int affectedRows = noteMapper.incrementViewCount(id);
        if (affectedRows == 0) {
            throw new BusinessException("笔记不存在");
        }

        String cacheKey = buildNoteDetailCacheKey(id);
        NoteDetailVO cachedDetail = (NoteDetailVO) redisTemplate.opsForValue().get(cacheKey);

        if (cachedDetail != null) {
            Integer latestViewCount = noteMapper.selectViewCountById(id);
            if (latestViewCount == null) {
                throw new BusinessException("笔记不存在");
            }

            cachedDetail.setViewCount(latestViewCount);
            cleanUserStatsCache(cachedDetail.getUserId());
            cleanAdminStatsCache();
            log.info("命中笔记缓存详情缓存, KEY = {}", cacheKey);
            return cachedDetail;
        }

        NoteDetailVO noteDetail = noteMapper.selectById(id);
        if (noteDetail == null) {
            throw new BusinessException("笔记不存在");
        }

        redisTemplate.opsForValue().set(
                cacheKey,
                noteDetail
        );
        cleanUserStatsCache(noteDetail.getUserId());
        cleanAdminStatsCache();
        log.info("写入笔记详情缓存，KEY={}", cacheKey);
        return noteDetail;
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

    private int normalizeSearchPageSize(Integer pageSize) {
        if (pageSize == null || pageSize < 1) {
            return 6;
        }

        return Math.min(pageSize, 50);
    }

    private void cleanNoteListCache() {
        Set<String> keys = redisTemplate.keys(NOTE_LIST_CACHE_KEY_PREFIX + "*");
        if (keys == null || keys.isEmpty()) {
            return;
        }

        redisTemplate.delete(keys);
        log.info("清除 Redis 笔记列表缓存，KEYS={}", keys);
    }

    private void cleanNoteDetailCache(Integer id) {
        String cacheKey = buildNoteDetailCacheKey(id);
        redisTemplate.delete(cacheKey);
        log.info("清除 Redis 笔记详情缓存，KEY={}", cacheKey);
    }

    private void cleanUserStatsCache(Integer userId) {
        redisTemplate.delete(USER_STATS_CACHE_KEY_PREFIX + userId);
    }

    private void cleanAdminStatsCache() {
        redisTemplate.delete(ADMIN_STATS_CACHE_KEY);
    }

    private void cleanAdminCommentNoteTitlesCache() {
        redisTemplate.delete(ADMIN_COMMENT_NOTE_TITLES_CACHE_KEY);
    }

    private String buildNoteDetailCacheKey(Integer id) {
        return NOTE_DETAIL_CACHE_KEY_PREFIX + id;
    }
}
