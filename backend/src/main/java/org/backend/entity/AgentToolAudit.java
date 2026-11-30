package org.backend.entity;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AgentToolAudit {
    private Long id;
    private String requestId;
    private String invocationId;
    private Integer userId;
    private String toolName;
    private String argsSummary;
    private String promptVersion;
    private String status;
    private String errorCode;
    private LocalDateTime startedAt;
    private LocalDateTime finishedAt;
    private Long durationMs;
    private LocalDateTime createTime;
}
