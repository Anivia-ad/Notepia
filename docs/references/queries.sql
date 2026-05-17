-- Notepia reference queries
--
-- This file intentionally contains only non-destructive, read-only SQL examples.
-- Keep schema bootstrap and migrations in backend/src/main/resources/db/migration.
-- Do not place database dumps, real user data, password hashes, or DROP/LOCK statements here.

-- Recent public notes with course and author names.
SELECT
    n.id,
    n.title,
    c.name AS course_name,
    u.username AS author_username,
    n.view_count,
    n.create_time
FROM note n
JOIN course c ON c.id = n.course_id
JOIN user u ON u.id = n.user_id
ORDER BY n.create_time DESC
LIMIT 20;

-- Note count and total views by course.
SELECT
    c.id,
    c.name,
    c.department,
    COUNT(n.id) AS note_count,
    COALESCE(SUM(n.view_count), 0) AS total_views
FROM course c
LEFT JOIN note n ON n.course_id = c.id
GROUP BY c.id, c.name, c.department
ORDER BY note_count DESC, c.name ASC;

-- OAuth account binding overview without exposing provider secrets.
SELECT
    uoa.provider,
    COUNT(*) AS linked_account_count,
    MIN(uoa.create_time) AS first_linked_at,
    MAX(uoa.update_time) AS last_updated_at
FROM user_oauth_account uoa
GROUP BY uoa.provider
ORDER BY linked_account_count DESC;

-- Comment volume by note.
SELECT
    n.id AS note_id,
    n.title,
    COUNT(cm.id) AS comment_count,
    MAX(cm.create_time) AS latest_comment_time
FROM note n
LEFT JOIN comment cm ON cm.note_id = n.id
GROUP BY n.id, n.title
ORDER BY comment_count DESC, latest_comment_time DESC;
