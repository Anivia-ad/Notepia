package org.backend.utils;

import org.backend.entity.CurrentUser;

/**
 * 在一次请求的处理过程中，统一保存和读取当前登录用户信息。
 */
public final class UserContextHolder {
    private static final ThreadLocal<CurrentUser> HOLDER = new ThreadLocal<>();

    private UserContextHolder() {
    }

    public static void set(CurrentUser currentUser) {
        HOLDER.set(currentUser);
    }

    public static CurrentUser get() {
        return HOLDER.get();
    }

    public static Integer getUserId() {
        CurrentUser currentUser = HOLDER.get();
        return currentUser != null ? currentUser.getUserId() : null;
    }

    public static Integer getRole() {
        CurrentUser currentUser = HOLDER.get();
        return currentUser != null ? currentUser.getRole() : null;
    }

    //快速判断当前请求有没有已经解析出的登录用户
    public static boolean isLoggedIn() {
        return HOLDER.get() != null;
    }

    public static void clear() {
        HOLDER.remove();
    }
}
