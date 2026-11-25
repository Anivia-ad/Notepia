CREATE TABLE `agent_tool_audit` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '审计记录ID',
  `request_id` varchar(36) NOT NULL COMMENT 'Agent请求ID(UUID)',
  `invocation_id` varchar(128) NOT NULL COMMENT '工具调用ID',
  `user_id` int unsigned NOT NULL COMMENT '用户ID',
  `tool_name` varchar(64) NOT NULL COMMENT '工具名称',
  `args_summary` varchar(512) NOT NULL COMMENT '脱敏参数摘要JSON',
  `prompt_version` varchar(64) NOT NULL COMMENT 'Prompt版本号',
  `status` varchar(20) NOT NULL COMMENT '执行状态：running/succeeded/rejected/timed_out/failed',
  `error_code` varchar(64) DEFAULT NULL COMMENT '固定安全错误码',
  `started_at` datetime(3) NOT NULL COMMENT '开始时间',
  `finished_at` datetime(3) DEFAULT NULL COMMENT '结束时间',
  `duration_ms` bigint unsigned DEFAULT NULL COMMENT '执行耗时(毫秒)',
  `create_time` datetime NOT NULL COMMENT '创建时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_agent_tool_audit_request_invocation` (`request_id`, `invocation_id`),
  KEY `idx_agent_tool_audit_user_started` (`user_id`, `started_at`),
  KEY `idx_agent_tool_audit_tool_status` (`tool_name`, `status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='Agent工具调用审计与幂等表';
