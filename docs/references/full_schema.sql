-- =============================================================================
-- Notepia 校园笔记系统 - 完整数据库建表脚本 (已优化主键命名规范)
-- 数据库：notes    字符集：utf8mb4    排序规则：utf8mb4_0900_ai_ci
-- 包含 12 张业务表（7 张已有 + 5 张新增）
-- 生成时间：2026-05-27
-- =============================================================================

-- 建表顺序说明：
--   先建无外键依赖的基础表，再建有外键引用的业务表，最后建关联表和独立表。
--   删表顺序相反（先删引用方，再删被引用方），故 DROP 语句按反序排列。

SET NAMES utf8mb4;
SET
    FOREIGN_KEY_CHECKS = 0;

-- ========================== 清理旧表（如需重建） ==========================

DROP TABLE IF EXISTS operation_log;
DROP TABLE IF EXISTS notification;
DROP TABLE IF EXISTS note_tag;
DROP TABLE IF EXISTS tag;
DROP TABLE IF EXISTS note_favorite;
DROP TABLE IF EXISTS note_like;
DROP TABLE IF EXISTS ai_chat_message;
DROP TABLE IF EXISTS ai_chat_session;
DROP TABLE IF EXISTS user_oauth_account;
DROP TABLE IF EXISTS comment;
DROP TABLE IF EXISTS note;
DROP TABLE IF EXISTS course;
DROP TABLE IF EXISTS user;

-- =============================================================================
-- 1. user  用户表
-- =============================================================================
CREATE TABLE user
(
    user_id     INT UNSIGNED     NOT NULL AUTO_INCREMENT COMMENT '用户ID',
    username    VARCHAR(50)      NOT NULL COMMENT '用户名',
    email       VARCHAR(191)     NOT NULL COMMENT '邮箱',
    password    VARCHAR(100)     NOT NULL COMMENT 'BCrypt密码哈希',
    avatar      VARCHAR(255)              DEFAULT NULL COMMENT '头像URL',
    nickname    VARCHAR(50)               DEFAULT NULL COMMENT '昵称',
    bio         VARCHAR(500)              DEFAULT NULL COMMENT '个人简介',
    role        TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '0=普通用户, 1=管理员',
    create_time DATETIME         NOT NULL COMMENT '创建时间',
    update_time DATETIME         NOT NULL COMMENT '更新时间',
    PRIMARY KEY (user_id),
    UNIQUE KEY uk_user_username (username),
    UNIQUE KEY uk_user_email (email),
    KEY idx_user_role (role)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci COMMENT ='用户表';

-- =============================================================================
-- 2. course  课程表
-- =============================================================================
CREATE TABLE course
(
    course_id   INT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '课程ID',
    name        VARCHAR(100) NOT NULL COMMENT '课程名称',
    department  VARCHAR(100) NOT NULL COMMENT '院系/学院',
    create_time DATETIME     NOT NULL COMMENT '创建时间',
    update_time DATETIME     NOT NULL COMMENT '更新时间',
    PRIMARY KEY (course_id),
    UNIQUE KEY uk_course_name_department (name, department)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci COMMENT ='课程表';

-- =============================================================================
-- 3. note  笔记表
-- =============================================================================
CREATE TABLE note
(
    note_id     INT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '笔记ID',
    title       VARCHAR(200) NOT NULL COMMENT '笔记标题',
    content     LONGTEXT     NOT NULL COMMENT 'Markdown正文',
    user_id     INT UNSIGNED NOT NULL COMMENT '作者ID',
    course_id   INT UNSIGNED NOT NULL COMMENT '课程ID',
    view_count  INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '浏览量',
    create_time DATETIME     NOT NULL COMMENT '创建时间',
    update_time DATETIME     NOT NULL COMMENT '更新时间',
    PRIMARY KEY (note_id),
    KEY idx_note_course_time (course_id, create_time),
    KEY idx_note_user_time (user_id, create_time),
    KEY idx_note_create_time (create_time),
    CONSTRAINT fk_note_course FOREIGN KEY (course_id) REFERENCES course (course_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_note_user FOREIGN KEY (user_id) REFERENCES user (user_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci COMMENT ='笔记表';

-- =============================================================================
-- 4. comment  评论表
-- =============================================================================
CREATE TABLE comment
(
    comment_id  INT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '评论ID',
    note_id     INT UNSIGNED NOT NULL COMMENT '笔记ID',
    user_id     INT UNSIGNED NOT NULL COMMENT '评论用户ID',
    content     TEXT         NOT NULL COMMENT '评论内容',
    create_time DATETIME     NOT NULL COMMENT '创建时间',
    update_time DATETIME     NOT NULL COMMENT '更新时间',
    PRIMARY KEY (comment_id),
    KEY idx_comment_note_time (note_id, create_time),
    KEY idx_comment_user_time (user_id, create_time),
    CONSTRAINT fk_comment_note FOREIGN KEY (note_id) REFERENCES note (note_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_comment_user FOREIGN KEY (user_id) REFERENCES user (user_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci COMMENT ='评论表';

-- =============================================================================
-- 5. user_oauth_account  第三方登录绑定表
-- =============================================================================
CREATE TABLE user_oauth_account
(
    oauth_id          INT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
    user_id           INT UNSIGNED NOT NULL COMMENT '本地用户ID',
    provider          VARCHAR(32)  NOT NULL COMMENT '第三方提供方：google/github',
    provider_user_id  VARCHAR(191) NOT NULL COMMENT '第三方平台用户唯一ID',
    provider_username VARCHAR(100)          DEFAULT NULL COMMENT '第三方用户名，如 GitHub login',
    email             VARCHAR(191)          DEFAULT NULL COMMENT '第三方返回邮箱',
    email_verified    TINYINT(1)   NOT NULL DEFAULT 0 COMMENT '第三方邮箱是否已验证',
    avatar            VARCHAR(255)          DEFAULT NULL COMMENT '第三方头像URL',
    create_time       DATETIME     NOT NULL COMMENT '创建时间',
    update_time       DATETIME     NOT NULL COMMENT '更新时间',
    PRIMARY KEY (oauth_id),
    UNIQUE KEY uk_oauth_provider_user (provider, provider_user_id),
    KEY idx_oauth_user_id (user_id),
    CONSTRAINT fk_oauth_user FOREIGN KEY (user_id) REFERENCES user (user_id) ON UPDATE CASCADE
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci COMMENT ='第三方登录绑定表';

-- =============================================================================
-- 6. ai_chat_session  AI笔记会话表
-- =============================================================================
CREATE TABLE ai_chat_session
(
    session_id      INT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT 'AI会话ID',
    user_id         INT UNSIGNED NOT NULL COMMENT '会话所属用户ID',
    note_id         INT UNSIGNED NOT NULL COMMENT '关联笔记ID',
    title           VARCHAR(100)          DEFAULT NULL COMMENT '会话标题',
    message_count   INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '消息数量',
    last_message_at DATETIME              DEFAULT NULL COMMENT '最后一条消息时间',
    create_time     DATETIME     NOT NULL COMMENT '创建时间',
    update_time     DATETIME     NOT NULL COMMENT '更新时间',
    PRIMARY KEY (session_id),
    KEY idx_ai_chat_session_user_note_time (user_id, note_id, last_message_at, session_id),
    KEY idx_ai_chat_session_note (note_id),
    CONSTRAINT fk_ai_chat_session_user FOREIGN KEY (user_id) REFERENCES user (user_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_ai_chat_session_note FOREIGN KEY (note_id) REFERENCES note (note_id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci COMMENT ='AI笔记会话表';

-- =============================================================================
-- 7. ai_chat_message  AI笔记会话消息表
-- =============================================================================
CREATE TABLE ai_chat_message
(
    msg_id      INT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT 'AI消息ID',
    session_id  INT UNSIGNED NOT NULL COMMENT 'AI会话ID',
    role        VARCHAR(20)  NOT NULL COMMENT '消息角色：user/assistant',
    content     LONGTEXT     NOT NULL COMMENT '消息内容',
    status      VARCHAR(20)  NOT NULL COMMENT '消息状态：success/failed',
    create_time DATETIME     NOT NULL COMMENT '创建时间',
    PRIMARY KEY (msg_id),
    KEY idx_ai_chat_message_session_time (session_id, create_time, msg_id),
    CONSTRAINT fk_ai_chat_message_session FOREIGN KEY (session_id) REFERENCES ai_chat_session (session_id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci COMMENT ='AI笔记会话消息表';

-- =============================================================================
-- 8. note_like  笔记点赞表  【新增】
-- =============================================================================
CREATE TABLE note_like
(
    like_id     INT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '点赞ID',
    note_id     INT UNSIGNED NOT NULL COMMENT '笔记ID',
    user_id     INT UNSIGNED NOT NULL COMMENT '点赞用户ID',
    create_time DATETIME     NOT NULL COMMENT '点赞时间',
    PRIMARY KEY (like_id),
    UNIQUE KEY uk_note_like_user_note (user_id, note_id),
    KEY idx_note_like_note (note_id),
    CONSTRAINT fk_note_like_note FOREIGN KEY (note_id) REFERENCES note (note_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_note_like_user FOREIGN KEY (user_id) REFERENCES user (user_id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci COMMENT ='笔记点赞表';

-- =============================================================================
-- 9. note_favorite  笔记收藏表  【新增】
-- =============================================================================
CREATE TABLE note_favorite
(
    fav_id      INT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '收藏ID',
    note_id     INT UNSIGNED NOT NULL COMMENT '笔记ID',
    user_id     INT UNSIGNED NOT NULL COMMENT '收藏用户ID',
    create_time DATETIME     NOT NULL COMMENT '收藏时间',
    PRIMARY KEY (fav_id),
    UNIQUE KEY uk_note_favorite_user_note (user_id, note_id),
    KEY idx_note_favorite_note (note_id),
    CONSTRAINT fk_note_favorite_note FOREIGN KEY (note_id) REFERENCES note (note_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_note_favorite_user FOREIGN KEY (user_id) REFERENCES user (user_id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci COMMENT ='笔记收藏表';

-- =============================================================================
-- 10. tag  标签表  【新增】
-- =============================================================================
CREATE TABLE tag
(
    tag_id      INT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '标签ID',
    name        VARCHAR(50)  NOT NULL COMMENT '标签名称',
    create_time DATETIME     NOT NULL COMMENT '创建时间',
    PRIMARY KEY (tag_id),
    UNIQUE KEY uk_tag_name (name)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci COMMENT ='标签表';

-- =============================================================================
-- 11. note_tag  笔记-标签关联表  【新增】
-- =============================================================================
CREATE TABLE note_tag
(
    nt_id   INT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '关联ID',
    note_id INT UNSIGNED NOT NULL COMMENT '笔记ID',
    tag_id  INT UNSIGNED NOT NULL COMMENT '标签ID',
    PRIMARY KEY (nt_id),
    UNIQUE KEY uk_note_tag (note_id, tag_id),
    KEY idx_note_tag_tag (tag_id),
    CONSTRAINT fk_note_tag_note FOREIGN KEY (note_id) REFERENCES note (note_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_note_tag_tag FOREIGN KEY (tag_id) REFERENCES tag (tag_id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci COMMENT ='笔记-标签关联表';

-- =============================================================================
-- 12. notification  站内通知表  【新增】
-- =============================================================================
CREATE TABLE notification
(
    notif_id    INT UNSIGNED     NOT NULL AUTO_INCREMENT COMMENT '通知ID',
    user_id     INT UNSIGNED     NOT NULL COMMENT '接收用户ID',
    type        VARCHAR(30)      NOT NULL COMMENT '通知类型：comment/like/favorite/system',
    title       VARCHAR(200)     NOT NULL COMMENT '通知标题',
    content     VARCHAR(500)              DEFAULT NULL COMMENT '通知摘要',
    source_id   INT UNSIGNED              DEFAULT NULL COMMENT '关联资源ID（笔记ID/评论ID等）',
    is_read     TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '0=未读, 1=已读',
    create_time DATETIME         NOT NULL COMMENT '创建时间',
    PRIMARY KEY (notif_id),
    KEY idx_notification_user_read_time (user_id, is_read, create_time),
    CONSTRAINT fk_notification_user FOREIGN KEY (user_id) REFERENCES user (user_id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci COMMENT ='站内通知表';

-- =============================================================================
-- 13. operation_log  操作日志表  【新增】
--     注意：日志表不设外键，独立于业务表生命周期
-- =============================================================================
CREATE TABLE operation_log
(
    log_id      INT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '日志ID',
    user_id     INT UNSIGNED DEFAULT NULL COMMENT '操作用户ID',
    username    VARCHAR(50)  DEFAULT NULL COMMENT '操作用户名（冗余，便于查询）',
    module      VARCHAR(50)  NOT NULL COMMENT '操作模块：note/comment/course/user',
    action      VARCHAR(50)  NOT NULL COMMENT '操作类型：create/update/delete',
    target_id   INT UNSIGNED DEFAULT NULL COMMENT '操作目标ID',
    detail      VARCHAR(500) DEFAULT NULL COMMENT '操作详情描述',
    ip          VARCHAR(50)  DEFAULT NULL COMMENT '操作IP',
    create_time DATETIME     NOT NULL COMMENT '操作时间',
    PRIMARY KEY (log_id),
    KEY idx_operation_log_user_time (user_id, create_time),
    KEY idx_operation_log_module_time (module, create_time)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci COMMENT ='操作日志表';

SET
    FOREIGN_KEY_CHECKS = 1;

-- =============================================================================
-- 表清单总览（共 13 张，12 张业务表 + 1 张 Flyway 元数据表）
-- =============================================================================
-- #   表名                    类型      状态
-- 1   user                    基础      已有
-- 2   course                  基础      已有
-- 3   note                    核心      已有
-- 4   comment                 互动      已有
-- 5   user_oauth_account      认证      已有
-- 6   ai_chat_session         AI        已有
-- 7   ai_chat_message         AI        已有
-- 8   note_like               互动      新增
-- 9   note_favorite           互动      新增
-- 10  tag                     分类      新增
-- 11  note_tag                关联      新增
-- 12  notification            通知      新增
-- 13  operation_log           审计      新增
-- (+  flyway_schema_history   元数据    Flyway自动管理)
-- =============================================================================