package org.backend.mapper;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.backend.entity.AgentToolAudit;

import java.time.LocalDateTime;

@Mapper
public interface AgentToolAuditMapper {
    int insert(AgentToolAudit audit);

    int updateTerminalState(@Param("requestId") String requestId,
                            @Param("invocationId") String invocationId,
                            @Param("status") String status,
                            @Param("errorCode") String errorCode,
                            @Param("finishedAt") LocalDateTime finishedAt,
                            @Param("durationMs") Long durationMs);

    AgentToolAudit selectByRequestAndInvocation(@Param("requestId") String requestId,
                                                @Param("invocationId") String invocationId);
}
