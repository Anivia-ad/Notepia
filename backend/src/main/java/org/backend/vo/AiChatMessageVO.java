package org.backend.vo;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class AiChatMessageVO {
    private Integer id;
    private Integer sessionId;
    private String role;
    private String content;
    private String status;
    private LocalDateTime createTime;
}
