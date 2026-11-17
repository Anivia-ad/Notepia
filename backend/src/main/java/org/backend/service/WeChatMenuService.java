package org.backend.service;

public interface WeChatMenuService {

    /**
     * 向微信服务器全量发布自定义菜单
     */
    void createCustomMenu();
}
