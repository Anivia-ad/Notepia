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

import java.util.ArrayList;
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
        List<WxMenuButton> buttons = new ArrayList<>();

        // 一级菜单 1：发现笔记
        WxMenuButton col1 = new WxMenuButton();
        col1.setName("发现笔记");

        WxMenuButton sub1_1 = new WxMenuButton();
        sub1_1.setType(WxConsts.MenuButtonType.VIEW);
        sub1_1.setName("热门精选");
        sub1_1.setUrl(baseUrl + "/notes");

        WxMenuButton sub1_2 = new WxMenuButton();
        sub1_2.setType(WxConsts.MenuButtonType.VIEW);
        sub1_2.setName("课程分类");
        sub1_2.setUrl(baseUrl + "/courses");

        WxMenuButton sub1_3 = new WxMenuButton();
        sub1_3.setType(WxConsts.MenuButtonType.CLICK);
        sub1_3.setName("今日精选");
        sub1_3.setKey(WeChatMenuConstant.MENU_TODAY_SELECTION);

        WxMenuButton sub1_4 = new WxMenuButton();
        sub1_4.setType(WxConsts.MenuButtonType.VIEW);
        sub1_4.setName("Markdown创作");
        sub1_4.setUrl(baseUrl + "/editor");

        col1.setSubButtons(List.of(sub1_1, sub1_2, sub1_3, sub1_4));
        buttons.add(col1);

        // 一级菜单 2：AI 助学
        WxMenuButton col2 = new WxMenuButton();
        col2.setName("AI 助学");

        WxMenuButton sub2_1 = new WxMenuButton();
        sub2_1.setType(WxConsts.MenuButtonType.VIEW);
        sub2_1.setName("对话研讨");
        sub2_1.setUrl(baseUrl + "/ai-chat");

        WxMenuButton sub2_2 = new WxMenuButton();
        sub2_2.setType(WxConsts.MenuButtonType.CLICK);
        sub2_2.setName("随堂测验");
        sub2_2.setKey(WeChatMenuConstant.MENU_AI_QUIZ);

        WxMenuButton sub2_3 = new WxMenuButton();
        sub2_3.setType(WxConsts.MenuButtonType.VIEW);
        sub2_3.setName("思维导图");
        sub2_3.setUrl(baseUrl + "/mindmap");

        WxMenuButton sub2_4 = new WxMenuButton();
        sub2_4.setType(WxConsts.MenuButtonType.CLICK);
        sub2_4.setName("速读摘要");
        sub2_4.setKey(WeChatMenuConstant.MENU_AI_SUMMARY);

        col2.setSubButtons(List.of(sub2_1, sub2_2, sub2_3, sub2_4));
        buttons.add(col2);

        // 一级菜单 3：我的服务
        WxMenuButton col3 = new WxMenuButton();
        col3.setName("我的服务");

        WxMenuButton sub3_1 = new WxMenuButton();
        sub3_1.setType(WxConsts.MenuButtonType.VIEW);
        sub3_1.setName("快捷登录");
        sub3_1.setUrl(backendBaseUrl + "/api/oauth/authorize/" + WeChatMpLoginStrategy.PROVIDER);

        WxMenuButton sub3_2 = new WxMenuButton();
        sub3_2.setType(WxConsts.MenuButtonType.VIEW);
        sub3_2.setName("我的收藏");
        sub3_2.setUrl(baseUrl + "/user/favorites");

        WxMenuButton sub3_3 = new WxMenuButton();
        sub3_3.setType(WxConsts.MenuButtonType.CLICK);
        sub3_3.setName("扫码登录");
        sub3_3.setKey(WeChatMenuConstant.MENU_QR_LOGIN);

        WxMenuButton sub3_4 = new WxMenuButton();
        sub3_4.setType(WxConsts.MenuButtonType.CLICK);
        sub3_4.setName("关于反馈");
        sub3_4.setKey(WeChatMenuConstant.MENU_ABOUT);

        col3.setSubButtons(List.of(sub3_1, sub3_2, sub3_3, sub3_4));
        buttons.add(col3);

        menu.setButtons(buttons);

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

    private String trimTrailingSlash(String url) {
        if (url != null && url.endsWith("/")) {
            return url.substring(0, url.length() - 1);
        }
        return url == null ? "" : url;
    }
}
