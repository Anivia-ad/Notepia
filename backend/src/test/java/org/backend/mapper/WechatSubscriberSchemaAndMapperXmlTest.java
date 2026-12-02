package org.backend.mapper;

import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.mapping.MappedStatement;
import org.apache.ibatis.session.Configuration;
import org.backend.entity.WechatSubscriber;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;

import java.io.InputStream;
import java.nio.charset.StandardCharsets;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class WechatSubscriberSchemaAndMapperXmlTest {

    @Test
    @DisplayName("Flyway V10 迁移脚本存在且定义 wechat_subscriber 订阅表与唯一索引")
    void v10MigrationContainsWechatSubscriberDdl() throws Exception {
        ClassPathResource migration = new ClassPathResource("db/migration/V10__add_wechat_subscriber_table.sql");
        assertTrue(migration.exists());

        String sql = migration.getContentAsString(StandardCharsets.UTF_8);
        assertTrue(sql.contains("CREATE TABLE `wechat_subscriber`"));
        assertTrue(sql.contains("`openid`"));
        assertTrue(sql.contains("`subscribed`"));
        assertTrue(sql.contains("`subscribe_time`"));
        assertTrue(sql.contains("`unsubscribe_time`"));
        assertTrue(sql.contains("`last_scene`"));
        assertTrue(sql.contains("uk_wechat_subscriber_openid"));
        assertFalse(sql.contains("user_oauth_account"));
    }

    @Test
    @DisplayName("WechatSubscriberMapper.xml 可正确解析并注册全部语句且与 user_oauth_account 解耦")
    void mapperXmlParsesAllStatementsWithoutTouchingOauthBindings() throws Exception {
        ClassPathResource mapperResource = new ClassPathResource("org/backend/mapper/WechatSubscriberMapper.xml");
        assertTrue(mapperResource.exists());

        String xmlText = mapperResource.getContentAsString(StandardCharsets.UTF_8);
        assertFalse(xmlText.contains("user_oauth_account"));

        Configuration configuration = new Configuration();
        configuration.setMapUnderscoreToCamelCase(true);
        try (InputStream in = mapperResource.getInputStream()) {
            new XMLMapperBuilder(in, configuration, mapperResource.getPath(), configuration.getSqlFragments()).parse();
        }

        MappedStatement selectByOpenid = configuration.getMappedStatement(
                "org.backend.mapper.WechatSubscriberMapper.selectByOpenid");
        MappedStatement upsertSubscribe = configuration.getMappedStatement(
                "org.backend.mapper.WechatSubscriberMapper.upsertSubscribe");
        MappedStatement upsertUnsubscribe = configuration.getMappedStatement(
                "org.backend.mapper.WechatSubscriberMapper.upsertUnsubscribe");

        assertNotNull(selectByOpenid);
        assertNotNull(upsertSubscribe);
        assertNotNull(upsertUnsubscribe);
        assertEquals(WechatSubscriber.class, selectByOpenid.getResultMaps().get(0).getType());
    }
}
