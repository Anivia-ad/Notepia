package org.backend.service.impl;

import com.github.pagehelper.Page;
import com.github.pagehelper.PageHelper;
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
import org.backend.vo.NoteCreateResponse;
import org.backend.vo.NoteDetailVO;
import org.backend.vo.NoteListItemVO;
import org.backend.vo.NoteSearchItemVO;
import org.backend.vo.PageResult;
import org.backend.vo.CourseCollectionVO;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

/**
 * 笔记业务服务实现。
 */

@Service
public class NoteServiceImpl implements NoteService {

    @Autowired
    private NoteMapper noteMapper;

    @Autowired
    private CourseMapper courseMapper;

    @Override
    public PageResult<NoteListItemVO> list(NotePageQueryParam queryParam) {
        //1. 设置分页参数
        int page = normalizePage(queryParam.getPage());
        int pageSize = normalizePageSize(queryParam.getPageSize());
        PageHelper.startPage(page, pageSize);

        //2. 执行查询
        List<NoteListItemVO> noteList = noteMapper.list(queryParam.getCourseId());

        //3. 解析查询结果并封装
        Page<NoteListItemVO> p = (Page<NoteListItemVO>) noteList;
        return new PageResult<>(p.getTotal(), p.getResult());
    }

    @Override
    public PageResult<NoteSearchItemVO> search(NoteSearchQueryParam queryParam) {
        String keyword = queryParam.getKeyword() == null ? "" : queryParam.getKeyword().trim();
        if (keyword.isEmpty()) {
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
    public NoteDetailVO detail(Integer id) {

        if (id == null || id < 1) {
            throw new BusinessException("笔记不存在");
        }

        int affectedRows = noteMapper.incrementViewCount(id);
        if (affectedRows == 0) {
            throw new BusinessException("笔记不存在");
        }

        NoteDetailVO noteDetail = noteMapper.selectById(id);

        if (noteDetail == null) {
            throw new BusinessException("笔记不存在");
        }

        return noteDetail;
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public NoteCreateResponse create(NoteCreateRequest request) {
        Integer userId = UserContextHolder.getUserId();
        if (userId == null) {
            throw new BusinessException("未登录");
        }

        if (courseMapper.countById(request.getCourseId()) == 0) {
            throw new BusinessException("课程不存在");
        }

        LocalDateTime now = LocalDateTime.now();

        Note note = Note.builder()
                .title(request.getTitle().trim())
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

        return new NoteCreateResponse(note.getId());
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public void update(Integer id, NoteUpdateRequest request) {
        if (id == null || id < 1) {
            throw new BusinessException("笔记不存在！");
        }
        Integer currentUserId = UserContextHolder.getUserId();
        if (currentUserId == null) {
            throw new BusinessException("未登录");
        }

        Integer noteAuthorId = noteMapper.selectUserIdById(id);

        if (noteAuthorId == null) {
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
                .title(request.getTitle().trim())
                .content(request.getContent())
                .courseId(request.getCourseId())
                .updateTime(LocalDateTime.now())
                .build();

        int affectedRows = noteMapper.update(note);
        if (affectedRows == 0) {
            throw new BusinessException("更新笔记失败");
        }
    }

    @Override
    public NoteDetailVO editDetail(Integer id) {
        if (id == null || id < 1) {
            throw new BusinessException("笔记不存在");
        }

        Integer currentUserId = UserContextHolder.getUserId();
        if (currentUserId == null) {
            throw new BusinessException("未登录");
        }

        NoteDetailVO noteDetail = noteMapper.selectById(id);
        if (noteDetail == null) {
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
        if (id == null || id < 1) {
            throw new BusinessException("笔记不存在");
        }

        Integer currentUserId = UserContextHolder.getUserId();
        if (currentUserId == null) {
            throw new BusinessException("未登录");
        }

        Integer noteAuthorId = noteMapper.selectUserIdById(id);
        if (noteAuthorId == null) {
            throw new BusinessException("笔记不存在");
        }

        if (!currentUserId.equals(noteAuthorId)) {
            throw new BusinessException("无权限删除该笔记");
        }

        int affectedRows = noteMapper.deleteById(id);
        if (affectedRows == 0) {
            throw new BusinessException("删除笔记失败");
        }
    }

    @Override
    public List<CourseCollectionVO> getUserCollections() {
        Integer userId = UserContextHolder.getUserId();
        if (userId == null) {
            throw new BusinessException("未登录");
        }

        return noteMapper.getCollectionsByUserId(userId);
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
