package org.backend.service.impl;

import cn.hutool.core.util.ObjectUtil;
import com.github.pagehelper.Page;
import com.github.pagehelper.PageHelper;
import org.backend.exception.BusinessException;
import org.backend.mapper.CommentMapper;
import org.backend.mapper.NoteMapper;
import org.backend.vo.CommentItemVO;
import org.backend.vo.NoteListItemVO;
import org.backend.vo.NoteSearchItemVO;
import org.backend.vo.PageResult;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;

import java.util.List;

import static org.backend.constant.MessageConstant.NOTE_NOT_FOUND;

/**
 * 内部业务辅助 Bean，不是对外服务接口
 */
@Service
public class NoteCacheService {

    @Autowired
    private NoteMapper noteMapper;

    @Autowired
    private CommentMapper commentMapper;

    /**
     * 使用规范化后的筛选和分页参数查询笔记列表。
     *
     * <p>该方法由 NoteServiceImpl 通过 Spring Bean 调用，避免同类自调用绕过缓存代理。
     * 入参应保持为已规范化值，确保 page、pageSize、username 的等价请求命中同一个缓存。</p>
     */
    @Cacheable(
            cacheNames = "note:list",
            key = "'page:' + #page + ':pageSize:' + #pageSize + ':courseId:' + (#courseId == null ? 'all' : #courseId) + ':username:' + (#username == null ? '' : #username) + ':sort:' + #sort"
    )
    public PageResult<NoteListItemVO> list(Integer courseId, String username, String sort, int page, int pageSize) {
        PageHelper.startPage(page, pageSize);

        List<NoteListItemVO> noteList = noteMapper.list(courseId, username, sort);

        Page<NoteListItemVO> p = (Page<NoteListItemVO>) noteList;
        return new PageResult<>(p.getTotal(), p.getResult());
    }

    @Cacheable(
            cacheNames = "note:search",
            key = "'keyword:' + #keyword + ':courseId:' + (#courseId == null ? 'all' : #courseId) + ':sort:' + #sort + ':page:' + #page + ':pageSize:' + #pageSize"
    )
    public PageResult<NoteSearchItemVO> search(String keyword, Integer courseId, String sort, int page, int pageSize) {
        PageHelper.startPage(page, pageSize);

        String escapedKeyword = escapeLikeKeyword(keyword);
        List<NoteSearchItemVO> noteList = noteMapper.search(escapedKeyword, courseId, sort);
        Page<NoteSearchItemVO> p = (Page<NoteSearchItemVO>) noteList;
        return new PageResult<>(p.getTotal(), p.getResult());
    }

    static String escapeLikeKeyword(String keyword) {
        if (keyword == null) {
            return "";
        }
        return keyword
                .replace("\\", "\\\\")
                .replace("%", "\\%")
                .replace("_", "\\_");
    }

    /**
     * 按笔记 ID 查询评论列表并写入 note:comments 缓存。
     * 由 CommentServiceImpl 在完成参数校验与布隆过滤器拦截后调用，避免非法/不存在 noteId 穿透到 Redis 与 MySQL。
     */
    @Cacheable(cacheNames = "note:comments", key = "'noteId:' + #noteId")
    public List<CommentItemVO> listCommentsByNoteId(Integer noteId) {
        Integer noteAuthorId = noteMapper.selectUserIdById(noteId);
        if (ObjectUtil.isNull(noteAuthorId)) {
            throw new BusinessException(NOTE_NOT_FOUND);
        }
        return commentMapper.selectByNoteId(noteId);
    }
}
