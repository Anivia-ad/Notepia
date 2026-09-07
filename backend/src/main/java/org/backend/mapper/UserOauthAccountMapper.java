package org.backend.mapper;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.backend.entity.UserOauthAccount;

@Mapper
public interface UserOauthAccountMapper {

    UserOauthAccount findByProviderAndProviderUserId(
            @Param("provider") String providerGithub,
            @Param("providerUserId") String providerUserId);

    void insert(UserOauthAccount newAccount);
}
