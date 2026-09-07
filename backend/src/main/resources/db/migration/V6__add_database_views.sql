CREATE OR REPLACE VIEW `v_note_list` AS
SELECT
  n.`id`,
  n.`title`,
  n.`course_id`,
  c.`name` AS `course_name`,
  n.`user_id`,
  u.`username`,
  n.`view_count`,
  n.`create_time`
FROM `note` n
JOIN `course` c ON n.`course_id` = c.`id`
JOIN `user` u ON n.`user_id` = u.`id`;

CREATE OR REPLACE VIEW `v_comment_list` AS
SELECT
  cm.`id`,
  cm.`note_id`,
  cm.`user_id`,
  u.`username`,
  cm.`content`,
  cm.`create_time`
FROM `comment` cm
JOIN `user` u ON cm.`user_id` = u.`id`;

CREATE OR REPLACE VIEW `v_admin_note_stats` AS
SELECT
  c.`id` AS `course_id`,
  c.`name` AS `course_name`,
  COUNT(n.`id`) AS `note_count`,
  COALESCE(SUM(n.`view_count`), 0) AS `total_views`
FROM `course` c
LEFT JOIN `note` n ON n.`course_id` = c.`id`
GROUP BY c.`id`, c.`name`;
