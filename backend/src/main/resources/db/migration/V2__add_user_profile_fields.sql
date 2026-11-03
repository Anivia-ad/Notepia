-- Add nickname and bio fields to user table
ALTER TABLE `user` 
ADD COLUMN `nickname` varchar(50) DEFAULT NULL COMMENT '昵称' AFTER `avatar`,
ADD COLUMN `bio` varchar(500) DEFAULT NULL COMMENT '个人简介' AFTER `nickname`;
