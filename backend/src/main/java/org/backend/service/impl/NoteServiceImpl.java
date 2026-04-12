package org.backend.service.impl;

import com.github.pagehelper.Page;
import com.github.pagehelper.PageHelper;
import org.backend.dto.NotePageQueryParam;
import org.backend.mapper.NoteMapper;
import org.backend.service.NoteService;
import org.backend.vo.NoteListItemVO;
import org.backend.vo.PageResult;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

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
