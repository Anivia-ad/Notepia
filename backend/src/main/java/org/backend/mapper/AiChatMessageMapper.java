package org.backend.mapper;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.backend.entity.AiChatMessage;
import org.backend.vo.AiChatMessageVO;

import java.util.List;

@Mapper
public interface AiChatMessageMapper {
    int insert(AiChatMessage message);

    List<AiChatMessageVO> selectBySessionId(Integer sessionId);

    List<AiChatMessageVO> selectRecentSuccessful(@Param("sessionId") Integer sessionId,
                                                 @Param("limit") Integer limit);

    int deleteByNoteId(Integer noteId);
}
