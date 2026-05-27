CREATE TABLE `ai_chat_session` (
  `id` int unsigned NOT NULL AUTO_INCREMENT COMMENT 'AI会话ID',
  `user_id` int unsigned NOT NULL COMMENT '会话所属用户ID',
  `note_id` int unsigned NOT NULL COMMENT '关联笔记ID',
  `title` varchar(100) DEFAULT NULL COMMENT '会话标题',
  `message_count` int unsigned NOT NULL DEFAULT '0' COMMENT '消息数量',
  `last_message_at` datetime DEFAULT NULL COMMENT '最后一条消息时间',
  `create_time` datetime NOT NULL COMMENT '创建时间',
  `update_time` datetime NOT NULL COMMENT '更新时间',
  PRIMARY KEY (`id`),
  KEY `idx_ai_chat_session_user_note_time` (`user_id`, `note_id`, `last_message_at`, `id`),
  KEY `idx_ai_chat_session_note` (`note_id`),
  CONSTRAINT `fk_ai_chat_session_user` FOREIGN KEY (`user_id`) REFERENCES `user` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_ai_chat_session_note` FOREIGN KEY (`note_id`) REFERENCES `note` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='AI笔记会话表';

CREATE TABLE `ai_chat_message` (
  `id` int unsigned NOT NULL AUTO_INCREMENT COMMENT 'AI消息ID',
  `session_id` int unsigned NOT NULL COMMENT 'AI会话ID',
  `role` varchar(20) NOT NULL COMMENT '消息角色：user/assistant',
  `content` longtext NOT NULL COMMENT '消息内容',
  `status` varchar(20) NOT NULL COMMENT '消息状态：success/failed',
  `create_time` datetime NOT NULL COMMENT '创建时间',
  PRIMARY KEY (`id`),
  KEY `idx_ai_chat_message_session_time` (`session_id`, `create_time`, `id`),
  CONSTRAINT `fk_ai_chat_message_session` FOREIGN KEY (`session_id`) REFERENCES `ai_chat_session` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='AI笔记会话消息表';
