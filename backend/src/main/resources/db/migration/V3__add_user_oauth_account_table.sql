CREATE TABLE user_oauth_account
(
    id                      INT UNSIGNED  NOT NULL AUTO_INCREMENT COMMENT '主键',
    user_id                 INT UNSIGNED  NOT NULL COMMENT '本地用户ID',
    provider                VARCHAR(32)   NOT NULL COMMENT '第三方提供方：google/github',
    provider_user_id        VARCHAR(191)  NOT NULL COMMENT '第三方平台用户唯一ID',
    provider_username       VARCHAR(100)  NULL COMMENT '第三方用户名，如 GitHub login',
    email                   VARCHAR(191)  NULL COMMENT '第三方返回邮箱',
    email_verified          TINYINT(1)    NOT NULL DEFAULT 0 COMMENT '第三方邮箱是否已验证',
    display_name            VARCHAR(100)  NULL COMMENT '第三方展示名',
    avatar                  VARCHAR(255)  NULL COMMENT '第三方头像URL',
    access_token_encrypted  VARCHAR(1000) NULL COMMENT '可选，首版可不存',
    refresh_token_encrypted VARCHAR(1000) NULL COMMENT '可选，首版可不存',
    expires_at              DATETIME      NULL COMMENT '可选，首版可不存',
    create_time             DATETIME      NOT NULL COMMENT '创建时间',
    update_time             DATETIME      NOT NULL COMMENT '更新时间',
    PRIMARY KEY (id),
    UNIQUE KEY uk_oauth_provider_user (provider, provider_user_id),
    KEY idx_oauth_user_id (user_id),
    CONSTRAINT fk_oauth_user
        FOREIGN KEY (user_id) REFERENCES user (id)
            ON UPDATE CASCADE
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4 COMMENT ='第三方登录绑定表';
