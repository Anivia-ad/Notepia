ALTER TABLE user_oauth_account
    DROP COLUMN display_name,
    DROP COLUMN access_token_encrypted,
    DROP COLUMN refresh_token_encrypted,
    DROP COLUMN expires_at;
