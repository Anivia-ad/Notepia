package org.backend.mapper;

import org.apache.ibatis.annotations.Mapper;
import org.backend.vo.NoteDetailVO;
import org.backend.vo.NoteListItemVO;

import java.util.List;

@Mapper
public interface NoteMapper {

    List<NoteListItemVO> list(Integer courseId);

    NoteDetailVO selectById(Integer id);

    int incrementViewCount(Integer id);
}
