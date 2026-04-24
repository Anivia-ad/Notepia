package org.backend.mapper;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.backend.entity.Note;
import org.backend.vo.NoteDetailVO;
import org.backend.vo.NoteListItemVO;
import org.backend.vo.NoteSearchItemVO;

import java.util.List;

@Mapper
public interface NoteMapper {

    List<NoteListItemVO> list(Integer courseId);

    List<NoteSearchItemVO> search(@Param("keyword") String keyword);

    NoteDetailVO selectById(Integer id);

    int incrementViewCount(Integer id);

    int insert(Note note);

    Integer selectUserIdById(Integer id);

    int update(Note note);

    int deleteById(Integer id);

    List<NoteListItemVO> getNotesByUserId(Integer userId);

    int deleteByUserId(Integer userId);
}
