create table course
(
    id          int unsigned auto_increment comment '课程ID'
        primary key,
    name        varchar(100) not null comment '课程名称',
    department  varchar(100) not null comment '院系/学院',
    create_time datetime     not null comment '创建时间',
    update_time datetime     not null comment '更新时间',
    constraint uk_course_name_department
        unique (name, department)
)
    comment '课程表';

create table user
(
    id          int unsigned auto_increment comment '用户ID'
        primary key,
    username    varchar(50)                  not null comment '用户名',
    password    varchar(100)                 not null comment 'BCrypt密码哈希',
    avatar      varchar(255)                 null comment '头像URL',
    role        tinyint unsigned default '0' not null comment '0=普通用户, 1=管理员',
    create_time datetime                     not null comment '创建时间',
    update_time datetime                     not null comment '更新时间',
    constraint uk_user_username
        unique (username)
)
    comment '用户表';

create table note
(
    id          int unsigned auto_increment comment '笔记ID'
        primary key,
    title       varchar(200)             not null comment '笔记标题',
    content     longtext                 not null comment 'Markdown正文',
    user_id     int unsigned             not null comment '作者ID',
    course_id   int unsigned             not null comment '课程ID',
    view_count  int unsigned default '0' not null comment '浏览量',
    create_time datetime                 not null comment '创建时间',
    update_time datetime                 not null comment '更新时间',
    constraint fk_note_course
        foreign key (course_id) references course (id)
            on update cascade,
    constraint fk_note_user
        foreign key (user_id) references user (id)
            on update cascade
)
    comment '笔记表';

create table comment
(
    id          int unsigned auto_increment comment '评论ID'
        primary key,
    note_id     int unsigned not null comment '笔记ID',
    user_id     int unsigned not null comment '评论用户ID',
    content     text         not null comment '评论内容',
    create_time datetime     not null comment '创建时间',
    update_time datetime     not null comment '更新时间',
    constraint fk_comment_note
        foreign key (note_id) references note (id)
            on update cascade on delete cascade,
    constraint fk_comment_user
        foreign key (user_id) references user (id)
            on update cascade
)
    comment '评论表';

create index idx_comment_note_time
    on comment (note_id, create_time);

create index idx_comment_user_time
    on comment (user_id, create_time);

create index idx_note_course_time
    on note (course_id, create_time);

create index idx_note_create_time
    on note (create_time);

create index idx_note_user_time
    on note (user_id, create_time);

create index idx_user_role
    on user (role);

