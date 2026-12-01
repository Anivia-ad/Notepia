package org.backend.mapper;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.backend.entity.WechatSubscriber;

import java.time.LocalDateTime;

@Mapper
public interface WechatSubscriberMapper {

    WechatSubscriber selectByOpenid(@Param("openid") String openid);

    int upsertSubscribe(WechatSubscriber subscriber);

    int upsertUnsubscribe(@Param("openid") String openid,
                          @Param("unsubscribeTime") LocalDateTime unsubscribeTime,
                          @Param("now") LocalDateTime now);
}
