package org.backend.mapper;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Select;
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

    @Select("SELECT note.id, title, course_id, user_id, user.username, view_count, " +
            "note.create_time FROM note , user WHERE user_id = #{userId} and user.id = user_id;")
    List<NoteListItemVO> getNotesByUserId(Integer userId);

    int deleteByUserId(Integer userId);
}
