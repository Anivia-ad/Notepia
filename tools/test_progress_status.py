"""Regression tests for the repository progress dashboard generator."""

import json
import tempfile
import unittest
from pathlib import Path

import tools.progress_status as progress


class ProgressStatusTests(unittest.TestCase):
    def test_current_source_matches_story_catalog(self):
        data = progress.read_json()
        _, stories = progress.parse_catalog()
        self.assertEqual(set(data["story_status"]), set(stories))
        self.assertEqual(sum(status == "done" for status in data["story_status"].values()), 30)
        self.assertEqual(data["story_status"]["9.3a"], "ready-for-dev")
        self.assertEqual(progress.status_source_checks(data, stories), [])

    def test_render_contains_current_epic_and_progress(self):
        data = progress.read_json()
        epics, stories = progress.parse_catalog()
        rendered = progress.render(data, epics, stories)
        self.assertIn("30/34 (88%)", rendered)
        self.assertIn("Epic 9：Python Agent 升级能力", rendered)
        self.assertIn("Story 9.3-A：工具协议与 Python 白名单执行", rendered)

    def test_set_story_updates_a_temp_source_and_dashboard(self):
        original_source = progress.SOURCE
        original_status_page = progress.STATUS_PAGE
        original_progress_page = progress.PROGRESS_PAGE
        try:
            with tempfile.TemporaryDirectory() as directory:
                root = Path(directory)
                progress.SOURCE = root / "status.json"
                progress.STATUS_PAGE = root / "STATUS.md"
                progress.PROGRESS_PAGE = root / "project-progress.md"
                progress.SOURCE.write_text(
                    original_source.read_text(encoding="utf-8"), encoding="utf-8"
                )
                progress.command_set_story("9.3a", "in-progress")
                data = json.loads(progress.SOURCE.read_text(encoding="utf-8"))
                self.assertEqual(data["story_status"]["9.3a"], "in-progress")
                self.assertIn("🟡 进行中", progress.STATUS_PAGE.read_text(encoding="utf-8"))
        finally:
            progress.SOURCE = original_source
            progress.STATUS_PAGE = original_status_page
            progress.PROGRESS_PAGE = original_progress_page


if __name__ == "__main__":
    unittest.main()
