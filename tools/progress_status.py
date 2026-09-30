"""Generate the repository progress dashboard from one tracked JSON source."""

from __future__ import annotations

import argparse
import json
import re
import sys
from datetime import datetime
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "docs" / "progress" / "status.json"
EPIC_PLAN = ROOT / "docs" / "exec-plans" / "active" / "campus-notes-mvp-epics-stories.md"
STATUS_PAGE = ROOT / "docs" / "STATUS.md"
PROGRESS_PAGE = ROOT / "docs" / "project-progress.md"

STORY_STATUSES = {"backlog", "ready-for-dev", "in-progress", "review", "done"}
STATUS_LABELS = {
    "backlog": ("待开始", "⚪"),
    "ready-for-dev": ("待开发", "🔵"),
    "in-progress": ("进行中", "🟡"),
    "review": ("待评审", "🟣"),
    "done": ("已完成", "✅"),
}
EPIC_STATUS_LABELS = {
    "backlog": ("待开始", "⚪"),
    "in-progress": ("进行中", "🟡"),
    "done": ("已完成", "✅"),
}
EPIC_RE = re.compile(r"^##\s+\d+\.\s+Epic\s+(\d+)[：:]\s*(.+?)\s*$", re.IGNORECASE)
STORY_RE = re.compile(r"^###\s+Story\s+(\d+)\.(\d+)(?:-?([a-z]))?[：:]?\s*(.+?)\s*$", re.IGNORECASE)
SNAPSHOT_STORY_RE = re.compile(r"^\s{2}(\d+)-(\d+)[a-z]?-[^:]+:\s*([a-z-]+)\s*$")


def now_text() -> str:
    # Keep the dashboard timestamp in the project's documented client timezone.
    try:
        from zoneinfo import ZoneInfo

        return datetime.now(ZoneInfo("Asia/Shanghai")).strftime("%Y-%m-%d %H:%M")
    except Exception:
        return datetime.now().strftime("%Y-%m-%d %H:%M")


def write_utf8_crlf(path: Path, text: str) -> None:
    normalized = text.replace("\r\n", "\n").replace("\r", "\n")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(normalized.replace("\n", "\r\n").encode("utf-8"))


def read_json() -> dict[str, Any]:
    if not SOURCE.exists():
        fail(f"missing source file: {SOURCE}")
    try:
        data = json.loads(SOURCE.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        fail(f"invalid JSON in {SOURCE}: {exc}")
    if not isinstance(data, dict):
        fail("status source must be a JSON object")
    return data


def parse_catalog() -> tuple[list[dict[str, Any]], dict[str, dict[str, Any]]]:
    if not EPIC_PLAN.exists():
        fail(f"missing epic/story plan: {EPIC_PLAN}")
    epics: list[dict[str, Any]] = []
    current_epic: dict[str, Any] | None = None
    for line in EPIC_PLAN.read_text(encoding="utf-8").splitlines():
        epic_match = EPIC_RE.match(line)
        if epic_match:
            current_epic = {
                "id": epic_match.group(1),
                "title": epic_match.group(2).rstrip("# "),
                "stories": [],
            }
            epics.append(current_epic)
            continue
        story_match = STORY_RE.match(line)
        if story_match and current_epic is not None:
            suffix = story_match.group(3)
            story_id = f"{story_match.group(1)}.{story_match.group(2)}{suffix.lower() if suffix else ''}"
            story = {
                "id": story_id,
                "title": story_match.group(4).rstrip("# "),
                "epic": current_epic["id"],
            }
            current_epic["stories"].append(story)
    if not epics or not any(epic["stories"] for epic in epics):
        fail("no Epic/Story headings found in the active story plan")
    stories = {story["id"]: story for epic in epics for story in epic["stories"]}
    return epics, stories


def status_source_checks(data: dict[str, Any], stories: dict[str, dict[str, Any]]) -> list[str]:
    errors: list[str] = []
    statuses = data.get("story_status")
    if not isinstance(statuses, dict):
        return ["story_status must be an object"]
    source_ids = set(statuses)
    catalog_ids = set(stories)
    missing = sorted(catalog_ids - source_ids)
    extra = sorted(source_ids - catalog_ids)
    if missing:
        errors.append("missing Story status: " + ", ".join(missing))
    if extra:
        errors.append("unknown Story status: " + ", ".join(extra))
    for story_id, status in statuses.items():
        if status not in STORY_STATUSES:
            errors.append(f"Story {story_id} has invalid status {status!r}")
    current = data.get("current")
    if not isinstance(current, dict):
        errors.append("current must be an object")
    else:
        current_story = current.get("story")
        if current_story not in stories:
            errors.append(f"current.story does not exist: {current_story!r}")
        elif current.get("status") != statuses.get(current_story):
            errors.append(
                f"current.status does not match Story {current_story}: "
                f"{current.get('status')!r} != {statuses.get(current_story)!r}"
            )
    for field in ("phase", "next_actions", "verification", "risks"):
        if field not in data:
            errors.append(f"missing top-level field: {field}")
    return errors


def fail(message: str) -> None:
    print(f"ERROR: {message}", file=sys.stderr)
    raise SystemExit(2)


def derived_epic_status(statuses: list[str]) -> str:
    if statuses and all(status == "done" for status in statuses):
        return "done"
    if statuses and all(status == "backlog" for status in statuses):
        return "backlog"
    return "in-progress"


def progress_bar(done: int, total: int, width: int = 24) -> str:
    filled = round(width * done / total) if total else 0
    return "[" + "█" * filled + "░" * (width - filled) + "]"


def status_text(status: str, epic: bool = False) -> str:
    labels = EPIC_STATUS_LABELS if epic else STATUS_LABELS
    label, icon = labels[status]
    return f"{icon} {label}"


def story_note(data: dict[str, Any], story_id: str) -> str:
    notes = data.get("story_notes", {})
    if isinstance(notes, dict) and isinstance(notes.get(story_id), str):
        return notes[story_id]
    return ""


def display_story_id(story_id: str) -> str:
    match = re.fullmatch(r"(\d+\.\d+)([a-z])", story_id, re.IGNORECASE)
    if match:
        return f"{match.group(1)}-{match.group(2).upper()}"
    return story_id


def render(data: dict[str, Any], epics: list[dict[str, Any]], stories: dict[str, dict[str, Any]]) -> str:
    statuses: dict[str, str] = data["story_status"]
    done = sum(status == "done" for status in statuses.values())
    total = len(statuses)
    current = data["current"]
    current_story = stories[current["story"]]
    current_epic = next(epic for epic in epics if epic["id"] == current_story["epic"])
    updated = data.get("updated_at", "未记录")
    percentage = round(done / total * 100) if total else 0

    lines = [
        "# 项目进度看板",
        "",
        f"> 最后更新：**{updated}**　|　数据源：[`progress/status.json`](progress/status.json)",
        "> 运行 `python tools/progress_status.py check` 可检查状态是否过期。",
        "",
        "## 当前结论",
        "",
        f"**{data['phase']}**",
        "",
        "| 指标 | 当前值 |",
        "| --- | --- |",
        f"| 总体进度 | **{done}/{total} ({percentage}%)** {progress_bar(done, total)} |",
        f"| 当前 Epic | **Epic {current_epic['id']}：{current_epic['title']}** |",
        f"| 当前 Story | **Story {display_story_id(current_story['id'])}：{current_story['title']}**（{status_text(current['status'])}） |",
        f"| 下一步 | {current.get('next_action', '见下方行动清单')} |",
        f"| 阻塞项 | {'；'.join(data.get('risks', [])) if data.get('risks') else '暂无'} |",
        "",
        "## Epic 总览",
        "",
        "| Epic | 主题 | 完成度 | 状态 |",
        "| --- | --- | ---: | --- |",
    ]
    for epic in epics:
        epic_statuses = [statuses[story["id"]] for story in epic["stories"]]
        epic_done = sum(status == "done" for status in epic_statuses)
        epic_status = derived_epic_status(epic_statuses)
        lines.append(
            f"| Epic {epic['id']} | {epic['title']} | {epic_done}/{len(epic_statuses)} | "
            f"{status_text(epic_status, epic=True)} |"
        )

    lines.extend(["", "## 当前 Epic 的 Story", ""])
    lines.append(f"### Epic {current_epic['id']}：{current_epic['title']}")
    lines.extend(["", "| Story | 状态 | 说明 |", "| --- | --- | --- |"])
    for story in current_epic["stories"]:
        story_id = story["id"]
        status = statuses[story_id]
        note = story_note(data, story_id)
        if not note:
            note = "已完成" if status == "done" else "等待进入实施"
        lines.append(f"| {display_story_id(story_id)} {story['title']} | {status_text(status)} | {note} |")

    lines.extend(["", "## 接下来做什么", ""])
    for index, action in enumerate(data.get("next_actions", []), start=1):
        lines.append(f"{index}. {action}")

    lines.extend(["", "## 最近验证", "", "| 检查 | 结果 | 日期 | 备注 |", "| --- | --- | --- | --- |"])
    for item in data.get("verification", []):
        lines.append(
            f"| `{item['name']}` | {item['result']} | {item.get('date', '未记录')} | "
            f"{item.get('note', '')} |"
        )

    lines.extend([
        "",
        "## 如何更新",
        "",
        "```powershell",
        "python tools/progress_status.py set-story 9.3a in-progress",
        "python tools/progress_status.py sync",
        "python tools/progress_status.py check",
        "```",
        "",
        "状态文件只维护当前事实；Sprint Plan、Story 文档和回顾文件保留范围、决策与历史证据。",
        "",
    ])
    return "\n".join(lines)


def generate(data: dict[str, Any]) -> None:
    epics, stories = parse_catalog()
    errors = status_source_checks(data, stories)
    if errors:
        fail("; ".join(errors))
    output = render(data, epics, stories)
    write_utf8_crlf(STATUS_PAGE, output)
    # Keep the old path usable for existing links while making it generated too.
    compatibility = "# 项目进度\n\n> 本页由 `docs/STATUS.md` 生成，当前进度请直接查看：\n> [打开项目进度看板](STATUS.md)\n\n---\n\n" + output
    write_utf8_crlf(PROGRESS_PAGE, compatibility)


def load_snapshot_status() -> dict[str, str]:
    snapshot = ROOT / "_bmad-output" / "implementation-artifacts" / "sprint-status.yaml"
    if not snapshot.exists():
        return {}
    statuses: dict[str, str] = {}
    for line in snapshot.read_text(encoding="utf-8").splitlines():
        match = SNAPSHOT_STORY_RE.match(line)
        if match:
            statuses[f"{match.group(1)}.{match.group(2)}"] = match.group(3)
    return statuses


def command_init() -> None:
    if SOURCE.exists():
        fail(f"source already exists: {SOURCE}")
    epics, stories = parse_catalog()
    snapshot_status = load_snapshot_status()
    story_status = {
        story_id: snapshot_status.get(
            story_id, "ready-for-dev" if story_id == "9.3a" else "backlog"
        )
        for story_id in stories
    }
    current_story = "9.3a" if "9.3a" in stories else next(iter(stories))
    data = {
        "schema_version": 1,
        "project": "SaaS",
        "updated_at": "2026-09-30 13:42",
        "phase": "课程项目 MVP 已完成，Epic 9 Python Agent 升级进入 Story 9.3-A 开发准备。",
        "current": {
            "epic": stories[current_story]["epic"],
            "story": current_story,
            "status": story_status[current_story],
            "next_action": "实现 Story 9.3-A 的 summarize、quiz、mindmap 工具协议与 Python 双重白名单。",
        },
        "story_status": story_status,
        "story_notes": {
            "9.1": "FastAPI、Pydantic、服务认证、健康检查、内部协议、pytest 12 项和 Ruff 已完成。",
            "9.2": "Java-Python 对话迁移、SSE 兼容、首 token 前安全降级、取消、消息落库和真实联调已完成；P0/P1 已关闭。",
            "9.3a": "工具协议与 Python 白名单执行，正式工具名为 summarize、quiz、mindmap。",
            "9.3b": "Java 工具执行边界与权限校验，依赖 9.3a。",
            "9.3c": "工具审计、幂等、Prompt 版本与合规闸门，依赖 9.3a、9.3b。",
            "9.3d": "Agent 跨请求熔断与健康检查路由，依赖 9.3b。",
        },
        "next_actions": [
            "冻结 summarize、quiz、mindmap 的最小工具协议和白名单。",
            "实现 Python 工具注册、双重白名单、轮次与超时限制，以及 Java 认证、权限和业务执行边界。",
            "补齐工具审计与幂等、Prompt 版本、输入和最终结果合规闸门、跨请求熔断与健康检查路由。",
            "完成 Python、Java 定向与全量回归，并用真实登录态验证普通问答、总结、测验和思维导图。",
        ],
        "risks": [],
        "verification": [
            {"name": "pnpm test:run", "result": "通过", "date": "2026-09-28", "note": "30 个测试通过。"},
            {"name": "pnpm type-check", "result": "通过", "date": "2026-09-28", "note": "TypeScript 类型检查通过。"},
            {"name": "pnpm build", "result": "通过", "date": "2026-09-28", "note": "保留既有大 chunk 警告。"},
            {"name": "Agent pytest / Ruff", "result": "通过", "date": "2026-09-28", "note": "pytest 12 passed，Ruff 通过。"},
            {"name": "后端 Maven 测试", "result": "通过", "date": "2026-09-28", "note": "定向 21 项、全量 83 项通过。"},
            {"name": "真实 SSE 联调", "result": "通过", "date": "2026-09-28", "note": "浏览器收到 chunk / done，assistant 消息成功落库。"},
        ],
    }
    SOURCE.parent.mkdir(parents=True, exist_ok=True)
    write_utf8_crlf(SOURCE, json.dumps(data, ensure_ascii=False, indent=2) + "\n")
    generate(data)
    print(f"initialized {SOURCE}")


def command_set_story(story_id: str, status: str) -> None:
    data = read_json()
    epics, stories = parse_catalog()
    if story_id not in stories:
        fail(f"unknown Story: {story_id}")
    if status not in STORY_STATUSES:
        fail(f"invalid Story status: {status}")
    data["story_status"][story_id] = status
    data["updated_at"] = now_text()
    current = data.setdefault("current", {})
    if status != "done":
        current.update({"epic": stories[story_id]["epic"], "story": story_id, "status": status})
    else:
        remaining = [
            story["id"]
            for epic in epics
            for story in epic["stories"]
            if data["story_status"][story["id"]] != "done"
        ]
        if remaining:
            next_story = remaining[0]
            current.update({"epic": stories[next_story]["epic"], "story": next_story, "status": data["story_status"][next_story]})
    SOURCE.write_bytes((json.dumps(data, ensure_ascii=False, indent=2) + "\n").replace("\n", "\r\n").encode("utf-8"))
    generate(data)
    print(f"updated Story {story_id} -> {status}")


def command_check() -> None:
    data = read_json()
    epics, stories = parse_catalog()
    errors = status_source_checks(data, stories)
    if errors:
        fail("; ".join(errors))
    expected = render(data, epics, stories)
    expected_progress = "# 项目进度\n\n> 本页由 `docs/STATUS.md` 生成，当前进度请直接查看：\n> [打开项目进度看板](STATUS.md)\n\n---\n\n" + expected
    for path, expected_text in ((STATUS_PAGE, expected), (PROGRESS_PAGE, expected_progress)):
        if not path.exists():
            errors.append(f"generated file missing: {path}")
            continue
        actual = path.read_text(encoding="utf-8").replace("\r\n", "\n")
        if actual != expected_text:
            errors.append(f"generated file is stale: {path}")
    if errors:
        fail("; ".join(errors))
    done = sum(status == "done" for status in data["story_status"].values())
    print(f"PASS: {done}/{len(data['story_status'])} stories done; generated files are current")


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("init", help="create the tracked source from the current local snapshot")
    sub.add_parser("sync", help="generate docs/STATUS.md and docs/project-progress.md")
    sub.add_parser("check", help="validate the source and generated files")
    set_story = sub.add_parser("set-story", help="update one Story status and regenerate the dashboard")
    set_story.add_argument("story_id", help="for example 9.3")
    set_story.add_argument("status", choices=sorted(STORY_STATUSES))
    return parser


def main() -> None:
    args = build_parser().parse_args()
    if args.command == "init":
        command_init()
    elif args.command == "sync":
        data = read_json()
        generate(data)
        print("synced docs/STATUS.md and docs/project-progress.md")
    elif args.command == "check":
        command_check()
    elif args.command == "set-story":
        command_set_story(args.story_id, args.status)


if __name__ == "__main__":
    main()
