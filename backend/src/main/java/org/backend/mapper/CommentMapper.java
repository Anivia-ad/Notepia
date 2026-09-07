package org.backend.mapper;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.backend.entity.Comment;
import org.backend.vo.AdminCommentItemVO;
import org.backend.vo.CommentItemVO;

import java.util.List;

@Mapper
public interface CommentMapper {
    int insert(Comment comment);

    List<CommentItemVO> selectByNoteId(Integer noteId);

    CommentItemVO selectItemById(Integer id);

    List<AdminCommentItemVO> selectAdminPage(@Param("noteTitle") String noteTitle);

    List<String> selectAdminNoteTitles();

    int countById(Integer id);

    int deleteById(Integer id);

    int deleteByNoteId(Integer noteId);

    Integer selectNoteIdById(Integer id);
}
