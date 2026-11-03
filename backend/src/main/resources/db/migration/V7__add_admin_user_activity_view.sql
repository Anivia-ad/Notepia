CREATE OR REPLACE VIEW `v_admin_user_activity` AS
SELECT
  u.`id` AS `user_id`,
  u.`username`,
  u.`avatar`,
  COALESCE(ns.`note_count`, 0) AS `note_count`,
  COALESCE(cs.`comment_count`, 0) AS `comment_count`,
  COALESCE(ns.`total_views`, 0) AS `total_views`,
  COALESCE(ns.`note_count`, 0) * 3 + COALESCE(cs.`comment_count`, 0) AS `activity_score`
FROM `user` u
LEFT JOIN (
  SELECT
    `user_id`,
    COUNT(*) AS `note_count`,
    COALESCE(SUM(`view_count`), 0) AS `total_views`
  FROM `note`
  GROUP BY `user_id`
) ns ON ns.`user_id` = u.`id`
LEFT JOIN (
  SELECT
    `user_id`,
    COUNT(*) AS `comment_count`
  FROM `comment`
  GROUP BY `user_id`
) cs ON cs.`user_id` = u.`id`
WHERE ns.`note_count` IS NOT NULL OR cs.`comment_count` IS NOT NULL;
