package org.backend.service.impl;

import org.backend.entity.AiChatMessage;
import org.backend.exception.BusinessException;
import org.backend.mapper.AiChatMessageMapper;
import org.backend.mapper.AiChatSessionMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;

import static org.backend.constant.MessageConstant.AI_MESSAGE_SAVE_FAILED;
import static org.backend.constant.MessageConstant.AI_SESSION_UPDATE_FAILED;

@Service
public class AiChatPersistenceService {
    private static final String ROLE_ASSISTANT = "assistant";
    private static final String STATUS_SUCCESS = "success";

    private final AiChatMessageMapper messageMapper;
    private final AiChatSessionMapper sessionMapper;

    public AiChatPersistenceService(AiChatMessageMapper messageMapper, AiChatSessionMapper sessionMapper) {
        this.messageMapper = messageMapper;
        this.sessionMapper = sessionMapper;
    }

    @Transactional(rollbackFor = Exception.class)
    public AiChatMessage saveSuccessfulAssistantMessage(Integer sessionId, String content) {
        LocalDateTime now = LocalDateTime.now();
        AiChatMessage message = AiChatMessage.builder()
                .sessionId(sessionId)
                .role(ROLE_ASSISTANT)
                .content(content)
                .status(STATUS_SUCCESS)
                .createTime(now)
                .build();

        int insertedRows = messageMapper.insert(message);
        if (insertedRows == 0 || message.getId() == null) {
            throw new BusinessException(AI_MESSAGE_SAVE_FAILED);
        }

        int updatedRows = sessionMapper.updateAfterMessage(sessionId, null, now, now);
        if (updatedRows == 0) {
            throw new BusinessException(AI_SESSION_UPDATE_FAILED);
        }
        return message;
    }
}
