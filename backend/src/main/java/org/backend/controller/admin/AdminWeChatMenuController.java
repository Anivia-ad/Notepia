package org.backend.controller.admin;

import org.backend.entity.Result;
import org.backend.service.WeChatMenuService;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 微信自定义菜单管理端控制器
 * 同时支持管理员端点 /api/admin/wechat/menu 与调试端点 /api/wechat/menu
 */
@RestController
@RequestMapping({"/api/admin/wechat/menu", "/api/wechat/menu"})
public class AdminWeChatMenuController {

    private final WeChatMenuService weChatMenuService;

    public AdminWeChatMenuController(WeChatMenuService weChatMenuService) {
        this.weChatMenuService = weChatMenuService;
    }

    /**
     * 手动触发向微信服务器全量发布自定义菜单
     */
    @PostMapping("/publish")
    public Result<String> publishMenu() {
        weChatMenuService.createCustomMenu();
        return Result.success("微信公众号自定义菜单发布成功");
    }
}
