"""Externalized prompt registry and version lookup."""

import json
from collections.abc import Mapping
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from types import MappingProxyType
from typing import Any

PROMPTS_DIR = Path(__file__).resolve().parent
REQUIRED_LEARNING_TOOLS = ("summarize", "quiz", "mindmap")


class UnknownPromptVersionError(ValueError):
    """Raised when a requested promptVersion is not registered."""


@dataclass(frozen=True)
class AgentPrompts:
    """System and user-note templates for the top-level agent chat loop."""

    system: str
    note_user_template: str


@dataclass(frozen=True)
class ToolPrompt:
    """System and user templates for a single learning tool."""

    system: str
    user_template: str


@dataclass(frozen=True)
class PromptBundle:
    """Versioned collection of agent and learning-tool prompts."""

    version: str
    agent: AgentPrompts
    tools: Mapping[str, ToolPrompt]


def _require_non_empty_str(mapping: Mapping[str, Any], key: str, *, context: str) -> str:
    value = mapping.get(key)
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"{context}.{key} must be a non-empty string")
    return value


def _require_mapping(mapping: Mapping[str, Any], key: str, *, context: str) -> Mapping[str, Any]:
    value = mapping.get(key)
    if not isinstance(value, Mapping):
        raise TypeError(f"{context}.{key} must be an object")
    return value


def _parse_bundle(path: Path) -> PromptBundle:
    raw = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(raw, Mapping):
        raise TypeError(f"prompt file {path.name} must contain a JSON object")

    version = _require_non_empty_str(raw, "version", context=path.name)
    if version != path.stem:
        raise ValueError(f"prompt version {version!r} must match filename stem {path.stem!r}")

    agent_raw = _require_mapping(raw, "agent", context=path.name)
    agent = AgentPrompts(
        system=_require_non_empty_str(agent_raw, "system", context=f"{path.name}.agent"),
        note_user_template=_require_non_empty_str(
            agent_raw,
            "note_user_template",
            context=f"{path.name}.agent",
        ),
    )

    tools_raw = _require_mapping(raw, "tools", context=path.name)
    parsed_tools: dict[str, ToolPrompt] = {}
    for tool_name in REQUIRED_LEARNING_TOOLS:
        tool_entry = _require_mapping(tools_raw, tool_name, context=f"{path.name}.tools")
        parsed_tools[tool_name] = ToolPrompt(
            system=_require_non_empty_str(
                tool_entry,
                "system",
                context=f"{path.name}.tools.{tool_name}",
            ),
            user_template=_require_non_empty_str(
                tool_entry,
                "user_template",
                context=f"{path.name}.tools.{tool_name}",
            ),
        )

    return PromptBundle(
        version=version,
        agent=agent,
        tools=MappingProxyType(parsed_tools),
    )


@lru_cache(maxsize=1)
def _load_prompt_bundles() -> Mapping[str, PromptBundle]:
    bundles: dict[str, PromptBundle] = {}
    for path in sorted(PROMPTS_DIR.glob("*.json")):
        bundle = _parse_bundle(path)
        if bundle.version in bundles:
            raise ValueError(f"duplicate prompt version: {bundle.version}")
        bundles[bundle.version] = bundle
    return MappingProxyType(bundles)


def is_supported_prompt_version(version: str) -> bool:
    """Return True if the given promptVersion is registered."""
    return isinstance(version, str) and version in _load_prompt_bundles()


def get_prompt_bundle(version: str) -> PromptBundle:
    """Return the PromptBundle for a registered version or raise UnknownPromptVersionError."""
    bundles = _load_prompt_bundles()
    bundle = bundles.get(version)
    if bundle is None:
        raise UnknownPromptVersionError("unsupported promptVersion")
    return bundle


def list_prompt_versions() -> tuple[str, ...]:
    """Return all registered promptVersion identifiers in sorted order."""
    return tuple(sorted(_load_prompt_bundles().keys()))
