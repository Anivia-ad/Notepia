package org.backend.constant;

/**
 * 响应提示信息常量。
 */
public final class MessageConstant {
    private MessageConstant() {
    }

    public static final String SUCCESS = "success";

    public static final String DATA_EXISTS = "数据已存在";
    public static final String PARAM_ERROR = "请求参数不合法";
    public static final String BUSINESS_ERROR = "业务处理失败";
    public static final String SYSTEM_ERROR = "服务器异常，请稍后重试";
    public static final String REQUEST_METHOD_NOT_SUPPORTED = "请求方法不被支持";
    public static final String REQUEST_PARAM_TYPE_ERROR = "请求参数类型不正确";
    public static final String REQUEST_BODY_FORMAT_ERROR = "请求体格式不正确";
    public static final String REQUEST_MEDIA_TYPE_NOT_SUPPORTED = "请求格式不被支持";
    public static final String MISSING_REQUEST_PARAM_PREFIX = "缺少必需的请求参数：";
    public static final String MISSING_REQUEST_PART_PREFIX = "缺少必需的请求体部分：";
    public static final String MAX_UPLOAD_SIZE_EXCEEDED = "上传文件大小超出限制";
    public static final String REQUEST_RESOURCE_NOT_FOUND = "请求的资源不存在";
    public static final String RESOURCE_NOT_FOUND_MESSAGE = "资源不存在";
    public static final String ERROR_TRACE_PREFIX = "（错误编号：";
    public static final String ERROR_TRACE_SUFFIX = "）";

    public static final String LOGIN_REQUIRED = "当前操作需要登录";
    public static final String USER_NOT_LOGIN = "未登录";
    public static final String USER_LOGIN_EXPIRED = "登录已过期，请重新登录";
    public static final String ADMIN_LOGIN_EXPIRED = "后台登录已过期，请重新登录";
    public static final String ACCESS_FORBIDDEN = "没有权限访问该资源";
    public static final String ADMIN_ACCESS_FORBIDDEN = "当前账号无后台访问权限";

    public static final String USERNAME_OR_PASSWORD_ERROR = "用户名或密码错误";
    public static final String USER_NOT_FOUND = "用户不存在";
    public static final String USERNAME_EXISTS = "用户名已存在";
    public static final String EMAIL_EXISTS = "邮箱已存在";
    public static final String EMAIL_NOT_BOUND = "当前账号未绑定邮箱，请先绑定邮箱";
    public static final String EMAIL_NOT_REGISTERED = "该邮箱未注册";
    public static final String EMAIL_REQUIRED = "邮箱不能为空";
    public static final String EMAIL_FORMAT_ERROR = "邮箱格式不正确";
    public static final String EMAIL_LENGTH_MAX_191 = "邮箱长度不能超过191个字符";
    public static final String NEW_EMAIL_REQUIRED = "新邮箱不能为空";
    public static final String NEW_EMAIL_SAME_AS_CURRENT = "新邮箱不能与当前邮箱相同";
    public static final String NEW_EMAIL_USED = "新邮箱已被使用";
    public static final String PROFILE_EMAIL_PASSWORD_SEPARATE = "请分开修改邮箱和密码";
    public static final String USE_EMAIL_CHANGE_API = "请使用独立的邮箱修改接口";
    public static final String OLD_PASSWORD_REQUIRED = "修改密码需要输入旧密码";
    public static final String PASSWORD_CHANGE_CODE_REQUIRED = "修改密码需要输入验证码";
    public static final String OLD_PASSWORD_ERROR = "旧密码错误";
    public static final String PASSWORD_ERROR = "密码错误";
    public static final String USER_UPDATE_FAILED = "更新用户信息失败";
    public static final String EMAIL_CHANGE_FAILED = "修改邮箱失败";
    public static final String PASSWORD_RESET_FAILED = "密码重置失败";
    public static final String ACCOUNT_DELETE_FAILED = "注销账号失败";

    public static final String COURSE_NOT_FOUND = "课程不存在";
    public static final String COURSE_NAME_DEPARTMENT_EXISTS = "课程名称和院系的组合已存在，请使用其他名称或院系";
    public static final String COURSE_HAS_NOTES_PREFIX = "该课程下还有 ";
    public static final String COURSE_HAS_NOTES_SUFFIX = " 篇笔记，无法删除。请先删除相关笔记。";

    public static final String NOTE_NOT_FOUND = "笔记不存在";
    public static final String NOTE_CREATE_FAILED = "发布笔记失败";
    public static final String NOTE_UPDATE_FAILED = "更新笔记失败";
    public static final String NOTE_DELETE_FAILED = "删除笔记失败";
    public static final String NOTE_EDIT_FORBIDDEN = "无权限编辑该笔记";
    public static final String NOTE_DELETE_FORBIDDEN = "无权限删除该笔记";

    public static final String COMMENT_NOT_FOUND = "评论不存在";
    public static final String COMMENT_CONTENT_EMPTY = "评论内容不能为空";
    public static final String COMMENT_CONTENT_MAX_500 = "评论内容不能超过500个字符";
    public static final String COMMENT_CREATE_FAILED = "发表评论失败";
    public static final String COMMENT_DELETE_FAILED = "删除评论失败";

    public static final String VERIFICATION_PURPOSE_REQUIRED = "验证码用途不能为空";
    public static final String VERIFICATION_CODE_ERROR = "验证码错误或已过期";
    public static final String VERIFICATION_CODE_TOO_FREQUENT_TEMPLATE = "验证码发送过于频繁，请{}秒后再试";
    public static final String VERIFICATION_SERVICE_UNAVAILABLE = "验证码服务暂时不可用，请稍后重试";
    public static final String VERIFICATION_PURPOSE_INVALID = "验证码场景不合法";
    public static final String VERIFICATION_SENT = "验证码已发送，请查收邮件";
    public static final String VERIFICATION_CODE_REQUIRED = "验证码不能为空";
    public static final String VERIFICATION_CODE_SIZE_6 = "验证码长度为6位";
    public static final String VERIFICATION_CODE_PATTERN_6 = "验证码必须为6位数字";

    public static final String MAIL_SERVICE_UNAVAILABLE = "邮件服务暂时不可用，请稍后重试";
    public static final String MAIL_SUBJECT_REGISTER = "【Notepia校园笔记系统】注册验证码";
    public static final String MAIL_SUBJECT_PASSWORD_CHANGE = "【Notepia校园笔记系统】修改密码验证码";
    public static final String MAIL_SUBJECT_PASSWORD_RESET = "【Notepia校园笔记系统】重置密码验证码";
    public static final String MAIL_SUBJECT_EMAIL_CHANGE = "【Notepia校园笔记系统】修改邮箱验证码";
    public static final String MAIL_ACTION_REGISTER = "注册账号";
    public static final String MAIL_ACTION_PASSWORD_CHANGE = "修改密码";
    public static final String MAIL_ACTION_PASSWORD_RESET = "重置密码";
    public static final String MAIL_ACTION_EMAIL_CHANGE = "修改邮箱";
    public static final String MAIL_VERIFICATION_CONTENT_TEMPLATE = "尊敬的用户：\n\n您正在进行{}操作，验证码为：{}\n\n验证码有效期为5分钟，请尽快使用。\n如果不是您本人操作，请忽略此邮件。\n\nNotepia校园笔记系统团队";

    public static final String PAGE_MIN = "页码不能小于1";
    public static final String PAGE_SIZE_MIN = "每页数量不能小于1";
    public static final String PAGE_SIZE_MAX_20 = "每页数量不能超过20";
    public static final String PAGE_SIZE_MAX_50 = "每页数量不能超过50";
    public static final String STATS_RANGE_MIN = "统计范围不能小于1天";
    public static final String STATS_RANGE_MAX_30 = "统计范围不能超过30天";
    public static final String LIMIT_MIN = "数量不能小于1";
    public static final String LIMIT_MAX_20 = "数量不能超过20";
    public static final String TIME_RANGE_INVALID = "时间范围不合法";

    public static final String USERNAME_REQUIRED = "用户名不能为空";
    public static final String USERNAME_MAX_50 = "用户名长度不能超过50字符";
    public static final String USERNAME_SIZE_3_50 = "用户名长度应为3到50字符";
    public static final String PASSWORD_REQUIRED = "密码不能为空";
    public static final String NEW_PASSWORD_REQUIRED = "新密码不能为空";
    public static final String PASSWORD_INPUT_REQUIRED = "请输入密码";
    public static final String PASSWORD_MAX_50 = "密码长度不能超过50字符";
    public static final String PASSWORD_SIZE_6_50 = "密码长度应为6到50字符";
    public static final String PASSWORD_SIZE_6_50_WITH_UNIT = "密码长度应为6到50个字符";
    public static final String NICKNAME_MAX_50 = "昵称长度不能超过50个字符";
    public static final String BIO_MAX_500 = "个人简介长度不能超过500个字符";

    public static final String NOTE_ID_INVALID = "笔记ID不合法";
    public static final String NOTE_ID_REQUIRED = "笔记ID不能为空";
    public static final String COURSE_ID_INVALID = "课程ID不合法";
    public static final String COMMENT_ID_INVALID = "评论ID不合法";
    public static final String AI_SESSION_ID_INVALID = "AI会话ID不合法";
    public static final String TITLE_REQUIRED = "标题不能为空";
    public static final String TITLE_MAX_200 = "标题长度不能超过200字符";
    public static final String CONTENT_REQUIRED = "正文不能为空";
    public static final String COURSE_REQUIRED = "课程不能为空";
    public static final String COURSE_NAME_REQUIRED = "课程名称不能为空";
    public static final String COURSE_NAME_MAX_100 = "课程名称长度不能超过100个字符";
    public static final String COURSE_NAME_QUERY_MAX_100 = "课程名称不能超过100个字符";
    public static final String DEPARTMENT_REQUIRED = "院系不能为空";
    public static final String DEPARTMENT_MAX_100 = "院系长度不能超过100个字符";
    public static final String USERNAME_QUERY_MAX_50 = "用户名长度不能超过50字符";
    public static final String SEARCH_KEYWORD_MAX_100 = "搜索关键词不能超过100个字符";
    public static final String NOTE_SORT_INVALID = "排序方式不合法";
    public static final String NOTE_TITLE_MAX_200 = "笔记标题不能超过200个字符";

    public static final String QUESTION_REQUIRED = "问题不能为空";
    public static final String QUESTION_MAX_1000 = "问题不能超过1000个字符";
    public static final String AI_DEFAULT_SESSION_TITLE = "新对话";
    public static final String AI_SESSION_CREATE_FAILED = "创建AI会话失败";
    public static final String AI_SESSION_NOT_FOUND = "AI会话不存在";
    public static final String AI_MESSAGE_SAVE_FAILED = "保存AI消息失败";
    public static final String AI_SESSION_UPDATE_FAILED = "更新AI会话失败";
    public static final String AI_SERVICE_FAILED = "AI服务调用失败，请稍后重试";
    public static final String AI_EMPTY_RESPONSE = "AI服务未返回有效内容";
    public static final String AI_NOTE_EMPTY = "当前笔记内容为空，无法使用AI学习助手";
    public static final String AI_MINDMAP_FAILED = "思维导图生成失败，请稍后重试";
    public static final String AI_MINDMAP_EMPTY = "当前笔记内容不足以生成思维导图";
    public static final String AI_MINDMAP_ROOT_TITLE = "# 笔记大纲\n";
    public static final String AI_NOTE_TRUNCATED_SUFFIX = "\n\n（笔记过长，已截断尾部内容；请基于现有部分尽量生成完整大纲）";

    public static final String OAUTH_LOGIN_FAILED_PREFIX = "第三方认证失败：";
    public static final String OAUTH_PROVIDER_UNSUPPORTED = "不支持或未启用的第三方登录平台";
    public static final String OAUTH_PROVIDER_REQUIRED = "第三方登录平台标识不能为空";
    public static final String OAUTH_USER_ID_EMPTY = "第三方用户唯一标识为空";
    public static final String OAUTH_BOUND_USER_NOT_FOUND = "第三方账号绑定的本地用户不存在";
    public static final String OAUTH_LOGIN_SERIALIZE_FAILED = "第三方登录结果序列化失败";
    public static final String OAUTH_TICKET_EXPIRED = "第三方登录凭证已失效，请重新登录";
    public static final String OAUTH_LOGIN_PARSE_FAILED = "第三方登录结果解析失败，请重新登录";
    public static final String OAUTH_USERNAME_USED = "第三方账号用户名已被占用";
    public static final String OAUTH_DEFAULT_NICKNAME = "第三方用户";
    public static final String LOGIN_TICKET_REQUIRED = "登录凭证不能为空";
    public static final String CONTENT_CONTAINS_SENSITIVE_WORDS =
            "内容包含敏感词，请修改后再提交";

    public static final String MINIAPP_CODE_REQUIRED = "微信登录凭证不能为空";
    public static final String MINIAPP_LOGIN_UNAVAILABLE = "微信快捷登录暂不可用，请稍后重试或使用账号密码登录";
    public static final String MINIAPP_AUTH_FAILED = "微信身份校验未通过，请重新点击或使用账号密码登录";
    public static final String MINIAPP_LOGIN_RATE_LIMITED = "微信登录请求过于频繁，请稍后重试或使用账号密码登录";
    public static final String MINIAPP_ACCOUNT_RESTRICTED = "当前微信账号暂无法登录，请使用账号密码登录";
    public static final String MINIAPP_SERVICE_BUSY = "微信登录暂时失败，请检查网络后重试或使用账号密码登录";

    public static final String AVATAR_FILE_REQUIRED = "请选择需要上传的头像图片";
    public static final String AVATAR_FILE_TOO_LARGE = "头像图片大小不能超过 2MB";
    public static final String AVATAR_FILE_TYPE_INVALID = "仅支持 JPG、PNG、WEBP 或 GIF 格式的头像图片";
    public static final String AVATAR_UPLOAD_FAILED = "头像上传失败，请稍后重试";
}
