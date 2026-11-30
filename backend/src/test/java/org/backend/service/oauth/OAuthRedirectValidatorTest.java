package org.backend.service.oauth;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

class OAuthRedirectValidatorTest {

    @Test
    @DisplayName("合法站内相对路径去除首尾空白后原样放行")
    void allowsSafeInAppRelativePaths() {
        assertEquals("/courses", OAuthRedirectValidator.sanitize("/courses"));
        assertEquals("/notes/12", OAuthRedirectValidator.sanitize("  /notes/12  "));
        assertEquals("/notes?courseId=3&page=2", OAuthRedirectValidator.sanitize("/notes?courseId=3&page=2"));
        assertEquals("/notes/12?aiTab=mindmap#top", OAuthRedirectValidator.sanitize("/notes/12?aiTab=mindmap#top"));
        assertEquals("/notes/12#top?keep=1", OAuthRedirectValidator.sanitize("/notes/12#top?keep=1"));
        assertEquals("/notes#frag", OAuthRedirectValidator.sanitize("/notes#frag"));
        assertEquals("/note/publish", OAuthRedirectValidator.sanitize("/note/publish"));
        assertEquals("/user/my-notes", OAuthRedirectValidator.sanitize("/user/my-notes"));
        assertEquals("/administrator-guide", OAuthRedirectValidator.sanitize("/administrator-guide"));
    }

    @Test
    @DisplayName("外链、协议相对、控制字符、路径穿越、非法编码与 /admin 前缀均回退 /courses")
    void rejectsExternalProtocolRelativeTraversalAndAdminPaths() {
        assertEquals("/courses", OAuthRedirectValidator.sanitize(null));
        assertEquals("/courses", OAuthRedirectValidator.sanitize(""));
        assertEquals("/courses", OAuthRedirectValidator.sanitize("   "));
        assertEquals("/courses", OAuthRedirectValidator.sanitize("https://evil.example"));
        assertEquals("/courses", OAuthRedirectValidator.sanitize("http://evil.example/notes"));
        assertEquals("/courses", OAuthRedirectValidator.sanitize("javascript:alert(1)"));
        assertEquals("/courses", OAuthRedirectValidator.sanitize("courses"));
        assertEquals("/courses", OAuthRedirectValidator.sanitize("//evil.example"));
        assertEquals("/courses", OAuthRedirectValidator.sanitize("/\\evil.example"));
        assertEquals("/courses", OAuthRedirectValidator.sanitize("/%2f/evil.example"));
        assertEquals("/courses", OAuthRedirectValidator.sanitize("/admin"));
        assertEquals("/courses", OAuthRedirectValidator.sanitize("/admin/"));
        assertEquals("/courses", OAuthRedirectValidator.sanitize("/admin/dashboard"));
        assertEquals("/courses", OAuthRedirectValidator.sanitize("/admin?x=1#y"));
        assertEquals("/courses", OAuthRedirectValidator.sanitize("/admin#frag?x=1"));
        assertEquals("/courses", OAuthRedirectValidator.sanitize("/ADMIN/notes"));
        assertEquals("/courses", OAuthRedirectValidator.sanitize("/%61dmin/dashboard"));
        assertEquals("/courses", OAuthRedirectValidator.sanitize("/notes/../admin/dashboard"));
        assertEquals("/courses", OAuthRedirectValidator.sanitize("/notes/./secret"));
        assertEquals("/courses", OAuthRedirectValidator.sanitize("/notes/%2e%2e/admin"));
        assertEquals("/courses", OAuthRedirectValidator.sanitize("/notes/12\r\nX:1"));
        assertEquals("/courses", OAuthRedirectValidator.sanitize("/notes/\u001f12"));
        assertEquals("/courses", OAuthRedirectValidator.sanitize("/notes/\u007f12"));
        assertEquals("/courses", OAuthRedirectValidator.sanitize("/notes/%ZZ"));
        assertEquals("/courses", OAuthRedirectValidator.sanitize("/admin/%ZZ"));
    }
}
