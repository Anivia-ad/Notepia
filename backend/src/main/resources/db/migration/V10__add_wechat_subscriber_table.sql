CREATE TABLE `wechat_subscriber` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `openid` varchar(128) NOT NULL COMMENT '微信公众号用户OpenID',
  `subscribed` tinyint unsigned NOT NULL DEFAULT 1 COMMENT '订阅状态：1=已关注，0=已取关',
  `subscribe_time` datetime DEFAULT NULL COMMENT '最近一次关注时间',
  `unsubscribe_time` datetime DEFAULT NULL COMMENT '最近一次取关时间',
  `last_scene` varchar(128) DEFAULT NULL COMMENT '最近一次关注场景值（如 qrscene_*）',
  `create_time` datetime NOT NULL COMMENT '创建时间',
  `update_time` datetime NOT NULL COMMENT '更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_wechat_subscriber_openid` (`openid`),
  KEY `idx_wechat_subscriber_subscribed` (`subscribed`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='微信公众号订阅状态表';
