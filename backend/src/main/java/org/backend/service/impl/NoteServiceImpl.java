package org.backend.service.impl;

import com.github.pagehelper.Page;
import com.github.pagehelper.PageHelper;
import org.backend.dto.NotePageQueryParam;
import org.backend.exception.BusinessException;
import org.backend.mapper.NoteMapper;
import org.backend.service.NoteService;
import org.backend.vo.NoteDetailVO;
import org.backend.vo.NoteListItemVO;
import org.backend.vo.PageResult;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/**
 * 笔记业务服务实现。
 */

@Service
public class NoteServiceImpl implements NoteService {

    @Autowired
    private NoteMapper noteMapper;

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
