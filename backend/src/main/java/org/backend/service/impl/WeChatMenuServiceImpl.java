package org.backend.service.impl;

import me.chanjar.weixin.common.api.WxConsts;
import me.chanjar.weixin.common.bean.menu.WxMenu;
import me.chanjar.weixin.common.bean.menu.WxMenuButton;
import me.chanjar.weixin.common.error.WxErrorException;
import me.chanjar.weixin.mp.api.WxMpService;
import org.backend.constant.WeChatMenuConstant;
import org.backend.exception.BusinessException;
import org.backend.properties.WeChatMpProperties;
import org.backend.service.WeChatMenuService;
import org.backend.service.oauth.WeChatMpLoginStrategy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class WeChatMenuServiceImpl implements WeChatMenuService {

    private static final Logger log = LoggerFactory.getLogger(WeChatMenuServiceImpl.class);

    private final WxMpService wxMpService;
    private final WeChatMpProperties weChatMpProperties;

    public WeChatMenuServiceImpl(WxMpService wxMpService, WeChatMpProperties weChatMpProperties) {
        this.wxMpService = wxMpService;
        this.weChatMpProperties = weChatMpProperties;
    }

    @Override
    public void createCustomMenu() {
        String baseUrl = trimTrailingSlash(weChatMpProperties.getFrontendUrl());
        String backendBaseUrl = trimTrailingSlash(weChatMpProperties.getBackendUrl());

        WxMenu menu = new WxMenu();
        menu.setButtons(List.of(
                menuGroup("发现笔记", List.of(
                        viewButton("热门精选", baseUrl + "/notes"),
                        viewButton("课程分类", baseUrl + "/courses"),
                        viewButton("Markdown创作", baseUrl + "/note/publish")
                )),
                menuGroup("AI 助学", List.of(
                        viewButton("对话研讨", baseUrl + "/ai-chat"),
                        viewButton("思维导图", baseUrl + "/mindmap")
                )),
                menuGroup("我的服务", List.of(
                        viewButton("快捷登录", backendBaseUrl + "/api/oauth/authorize/" + WeChatMpLoginStrategy.PROVIDER),
                        viewButton("我的笔记", baseUrl + "/user/my-notes"),
                        clickButton("扫码登录", WeChatMenuConstant.MENU_QR_LOGIN),
                        clickButton("关于反馈", WeChatMenuConstant.MENU_ABOUT)
                ))
        ));

        try {
            log.info("开始向微信服务器同步自定义菜单...");
            wxMpService.getMenuService().menuCreate(menu);
            log.info("微信自定义菜单发布成功");
        } catch (WxErrorException e) {
            log.error("微信自定义菜单发布失败: errCode={}, errMsg={}",
                    e.getError().getErrorCode(), e.getError().getErrorMsg(), e);
            throw new BusinessException("微信自定义菜单发布失败: " + e.getError().getErrorMsg());
        }
    }

    private WxMenuButton menuGroup(String name, List<WxMenuButton> subButtons) {
        WxMenuButton group = new WxMenuButton();
        group.setName(name);
        group.setSubButtons(subButtons);
        return group;
    }

    private WxMenuButton viewButton(String name, String url) {
        WxMenuButton button = new WxMenuButton();
        button.setType(WxConsts.MenuButtonType.VIEW);
        button.setName(name);
        button.setUrl(url);
        return button;
    }

    private WxMenuButton clickButton(String name, String key) {
        WxMenuButton button = new WxMenuButton();
        button.setType(WxConsts.MenuButtonType.CLICK);
        button.setName(name);
        button.setKey(key);
        return button;
    }

    private String trimTrailingSlash(String url) {
        if (url != null && url.endsWith("/")) {
            return url.substring(0, url.length() - 1);
        }
        return url == null ? "" : url;
    }
}
