package org.backend.mapper;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.backend.entity.AiChatSession;
import org.backend.vo.AiChatSessionVO;

import java.time.LocalDateTime;
import java.util.List;

@Mapper
public interface AiChatSessionMapper {
    int insert(AiChatSession session);

    List<AiChatSessionVO> listByNoteAndUser(@Param("noteId") Integer noteId,
                                            @Param("userId") Integer userId);

    AiChatSession selectByIdForUser(@Param("id") Integer id,
                                    @Param("noteId") Integer noteId,
                                    @Param("userId") Integer userId);

    int updateAfterMessage(@Param("id") Integer id,
                           @Param("title") String title,
                           @Param("lastMessageAt") LocalDateTime lastMessageAt,
                           @Param("updateTime") LocalDateTime updateTime);

    int deleteByIdForUserAndNote(@Param("id") Integer id,
                                 @Param("noteId") Integer noteId,
                                 @Param("userId") Integer userId);

    int deleteByNoteId(Integer noteId);
}
