package org.backend.mapper;

import org.apache.ibatis.annotations.Mapper;
import org.backend.entity.Comment;
import org.backend.vo.CommentItemVO;

import java.util.List;

@Mapper
public interface CommentMapper {
    int insert(Comment comment);

    List<CommentItemVO> selectByNoteId(Integer noteId);

    CommentItemVO selectItemById(Integer id);
}
