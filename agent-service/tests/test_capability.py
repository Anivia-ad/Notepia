import base64
import hashlib
import hmac
import json
from copy import deepcopy

import pytest
from pydantic import ValidationError

from app.capability import parse_capability, validate_capability_binding
from app.model import AgentRunRequest

SECRET = b"test-agent-tool-capability-secret"
CLAIMS = {
    "aud": "agent-tool-callback",
    "exp": 1700000060,
    "iat": 1700000000,
    "nonce": "00000000-0000-4000-8000-000000000001",
    "noteId": 3,
    "requestId": "00000000-0000-4000-8000-000000000002",
    "role": 0,
    "sessionId": 9,
    "toolName": "read_session_context",
    "userId": 7,
}
FROZEN_CAPABILITY = (
    "v1.eyJhdWQiOiJhZ2VudC10b29sLWNhbGxiYWNrIiwiZXhwIjoxNzAwMDAwMDYwLCJpYXQiOjE3"
    "MDAwMDAwMDAsIm5vbmNlIjoiMDAwMDAwMDAtMDAwMC00MDAwLTgwMDAtMDAwMDAwMDAwMDAx"
    "Iiwibm90ZUlkIjozLCJyZXF1ZXN0SWQiOiIwMDAwMDAwMC0wMDAwLTQwMDAtODAwMC0wMDAw"
    "MDAwMDAwMDIiLCJyb2xlIjowLCJzZXNzaW9uSWQiOjksInRvb2xOYW1lIjoicmVhZF9zZXNz"
    "aW9uX2NvbnRleHQiLCJ1c2VySWQiOjd9.Is9y8srqfCMIwbqgAmWdx4B9aLknk7uY9HX1AhGHlaY"
)


def encode(value: bytes) -> str:
    return base64.urlsafe_b64encode(value).rstrip(b"=").decode("ascii")


def signed_payload(payload: bytes | str) -> str:
    if isinstance(payload, str):
        payload = payload.encode("utf-8")
    prefix = "v1." + encode(payload)
    signature = hmac.new(SECRET, prefix.encode("utf-8"), hashlib.sha256).digest()
    return prefix + "." + encode(signature)


def signed_claims(**changes) -> str:
    claims = {**CLAIMS, **changes}
    return signed_payload(json.dumps(claims, sort_keys=True, separators=(",", ":")))


def request_payload(*, business: bool = False) -> dict:
    payload = {
        "requestId": CLAIMS["requestId"],
        "sessionId": CLAIMS["sessionId"],
        "user": {"userId": CLAIMS["userId"], "role": CLAIMS["role"]},
        "note": {
            "noteId": CLAIMS["noteId"],
            "title": "栈与队列",
            "courseName": "数据结构",
            "content": "# 栈\n后进先出。",
        },
        "conversationHistory": [],
        "currentQuestion": "总结当前笔记",
        "allowedTools": ["summarize", "quiz", "mindmap"],
        "toolCapabilities": {},
        "promptVersion": "v2-grounding",
    }
    if business:
        payload["allowedTools"].append("read_session_context")
        payload["toolCapabilities"] = {"read_session_context": FROZEN_CAPABILITY}
    return payload


def binding(**changes) -> dict:
    return {
        "request_id": CLAIMS["requestId"],
        "user_id": CLAIMS["userId"],
        "role": CLAIMS["role"],
        "note_id": CLAIMS["noteId"],
        "session_id": CLAIMS["sessionId"],
        "tool_name": CLAIMS["toolName"],
        **changes,
    }


def test_frozen_cross_implementation_hmac_vector_and_binding():
    prefix, signature = FROZEN_CAPABILITY.rsplit(".", 1)
    expected = hmac.new(SECRET, prefix.encode("utf-8"), hashlib.sha256).digest()
    assert hmac.compare_digest(encode(expected), signature)
    assert signed_claims() == FROZEN_CAPABILITY
    assert parse_capability(FROZEN_CAPABILITY) == CLAIMS
    assert validate_capability_binding(FROZEN_CAPABILITY, **binding()) is None
    request = AgentRunRequest.model_validate(request_payload(business=True))
    assert request.tool_capabilities == {"read_session_context": FROZEN_CAPABILITY}


@pytest.mark.parametrize(
    "value",
    [
        None, False, 7, [], {}, FROZEN_CAPABILITY.encode(), "", " ",
        "v1", "v1..", "v1.payload.signature.extra",
        FROZEN_CAPABILITY.replace("v1.", "v2.", 1),
        " " + FROZEN_CAPABILITY, FROZEN_CAPABILITY + "\n",
        FROZEN_CAPABILITY.replace("v1.", "v1.+", 1),
    ],
)
def test_capability_requires_strict_versioned_nonempty_string(value):
    with pytest.raises(ValueError):
        parse_capability(value)


@pytest.mark.parametrize(
    "payload",
    [
        json.dumps(CLAIMS, separators=(", ", ": ")),
        json.dumps(dict(reversed(list(CLAIMS.items()))), separators=(",", ":")),
        json.dumps(CLAIMS, sort_keys=True, separators=(",", ":")) + "\n",
        json.dumps(CLAIMS, sort_keys=True, separators=(",", ":")).replace(
            '"aud"', '"\\u0061ud"', 1
        ),
        json.dumps(CLAIMS, sort_keys=True, separators=(",", ":"))[:-1] + ',"role":0}',
        "{}", "[]", "null", '"claims"', '{"aud":', b"\xff",
    ],
)
def test_signed_payload_must_use_canonical_unambiguous_utf8_json(payload):
    with pytest.raises(ValueError):
        parse_capability(signed_payload(payload))


@pytest.mark.parametrize("constant", ["NaN", "Infinity", "-Infinity"])
def test_non_json_numeric_constants_are_rejected(constant):
    payload = json.dumps(CLAIMS, sort_keys=True, separators=(",", ":"))
    payload = payload.replace('"iat":1700000000', '"iat":' + constant)
    with pytest.raises(ValueError):
        parse_capability(signed_payload(payload))


@pytest.mark.parametrize("part", ["payload", "signature"])
def test_base64url_padding_is_rejected(part):
    segments = FROZEN_CAPABILITY.split(".")
    segments[1 if part == "payload" else 2] += "="
    with pytest.raises(ValueError):
        parse_capability(".".join(segments))


def test_signature_with_noncanonical_unused_base64_bits_is_rejected():
    # Y and Z decode identically at this tail, but only Y is canonical.
    assert FROZEN_CAPABILITY.endswith("Y")
    capability = FROZEN_CAPABILITY[:-1] + "Z"
    with pytest.raises(ValueError):
        parse_capability(capability)


@pytest.mark.parametrize(("note_id", "tail", "alternate"), [(30, "Q", "R"), (300, "0", "1")])
def test_payload_with_noncanonical_unused_base64_bits_is_rejected(note_id, tail, alternate):
    prefix = signed_claims(noteId=note_id).rsplit(".", 1)[0]
    assert prefix.endswith(tail)
    prefix = prefix[:-1] + alternate
    signature = hmac.new(SECRET, prefix.encode("utf-8"), hashlib.sha256).digest()
    with pytest.raises(ValueError):
        parse_capability(prefix + "." + encode(signature))


@pytest.mark.parametrize("size", [0, 1, 31, 33, 64])
def test_signature_requires_exactly_32_bytes(size):
    prefix = FROZEN_CAPABILITY.rsplit(".", 1)[0]
    with pytest.raises(ValueError):
        parse_capability(prefix + "." + encode(b"x" * size))


@pytest.mark.parametrize("missing", list(CLAIMS))
def test_every_frozen_claim_is_required(missing):
    claims = deepcopy(CLAIMS)
    del claims[missing]
    with pytest.raises(ValueError):
        parse_capability(signed_payload(json.dumps(claims, sort_keys=True, separators=(",", ":"))))


def test_unknown_claim_is_rejected():
    with pytest.raises(ValueError):
        parse_capability(signed_claims(jwt="PRIVATE_JWT"))


@pytest.mark.parametrize("audience", ["", "other-callback", "AGENT-TOOL-CALLBACK", "业务工具", 1, None])
def test_audience_is_exact(audience):
    with pytest.raises(ValueError):
        parse_capability(signed_claims(aud=audience))


@pytest.mark.parametrize("field", ["iat", "exp", "userId", "role", "noteId", "sessionId"])
@pytest.mark.parametrize("kind", ["bool", "float", "string"])
def test_claim_integers_are_not_coerced(field, kind):
    value = CLAIMS[field]
    malformed = {"bool": bool(value), "float": float(value), "string": str(value)}[kind]
    with pytest.raises(ValueError):
        parse_capability(signed_claims(**{field: malformed}))


@pytest.mark.parametrize("field", ["userId", "noteId", "sessionId"])
@pytest.mark.parametrize("value", [0, -1])
def test_resource_ids_are_positive(field, value):
    with pytest.raises(ValueError):
        parse_capability(signed_claims(**{field: value}))


@pytest.mark.parametrize("role", [-1, 2])
def test_role_is_student_or_admin(role):
    with pytest.raises(ValueError):
        parse_capability(signed_claims(role=role))


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("requestId", "not-a-uuid"),
        ("requestId", "00000000000040008000000000000002"),
        ("requestId", "{00000000-0000-4000-8000-000000000002}"),
        ("requestId", "AAAAAAAA-0000-4000-8000-000000000002"),
        ("requestId", 7),
        ("nonce", "00000000-0000-1000-8000-000000000001"),
        ("nonce", "00000000-0000-4000-0000-000000000001"),
        ("nonce", "AAAAAAAA-0000-4000-8000-000000000001"),
        ("nonce", None),
        ("toolName", "summarize"),
        ("toolName", "read_session_context "),
        ("toolName", 7),
    ],
)
def test_identity_strings_and_nonce_uuid_version_are_strict(field, value):
    with pytest.raises(ValueError):
        parse_capability(signed_claims(**{field: value}))


def test_request_uuid_can_use_another_version_while_nonce_requires_v4():
    request_id = "00000000-0000-1000-8000-000000000002"
    assert parse_capability(signed_claims(requestId=request_id))["requestId"] == request_id


@pytest.mark.parametrize("seconds", [0, 59, 61, 120])
def test_claim_lifetime_is_structurally_exactly_60_seconds(seconds):
    with pytest.raises(ValueError):
        parse_capability(signed_claims(exp=CLAIMS["iat"] + seconds))


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("request_id", "00000000-0000-4000-8000-000000000003"),
        ("user_id", 8), ("role", 1), ("note_id", 4), ("session_id", 10),
        ("tool_name", "summarize"),
    ],
)
def test_all_request_binding_fields_must_match(field, value):
    with pytest.raises(ValueError):
        validate_capability_binding(FROZEN_CAPABILITY, **binding(**{field: value}))


def test_python_leaves_signature_and_expiry_authority_to_java():
    # This frozen grant has expired; Python preserves its original value for Java.
    request = AgentRunRequest.model_validate(request_payload(business=True))
    assert request.tool_capabilities["read_session_context"] == FROZEN_CAPABILITY
    prefix = FROZEN_CAPABILITY.rsplit(".", 1)[0]
    structurally_valid_forgery = prefix + "." + encode(b"x" * 32)
    assert parse_capability(structurally_valid_forgery) == CLAIMS
    payload = request_payload(business=True)
    payload["toolCapabilities"]["read_session_context"] = structurally_valid_forgery
    assert AgentRunRequest.model_validate(payload).tool_capabilities == payload["toolCapabilities"]


@pytest.mark.parametrize("allowed_tools", [[], ["summarize", "quiz", "mindmap"]])
def test_learning_request_explicit_empty_capability_map_is_valid(allowed_tools):
    payload = request_payload()
    payload["allowedTools"] = allowed_tools
    assert AgentRunRequest.model_validate(payload).tool_capabilities == {}


def test_tool_capabilities_map_is_required_even_for_learning_request():
    payload = request_payload()
    del payload["toolCapabilities"]
    with pytest.raises(ValidationError) as error:
        AgentRunRequest.model_validate(payload)
    assert any(item["loc"] == ("toolCapabilities",) for item in error.value.errors())


@pytest.mark.parametrize("value", [None, [], [["summarize", "value"]], "{}"])
def test_tool_capabilities_must_be_a_dict(value):
    payload = request_payload()
    payload["toolCapabilities"] = value
    with pytest.raises(ValidationError):
        AgentRunRequest.model_validate(payload)


@pytest.mark.parametrize("key", [7, True, 1.5, b"summarize", None])
def test_tool_capability_keys_are_not_coerced(key):
    payload = request_payload()
    payload["toolCapabilities"] = {key: "value"}
    with pytest.raises(ValidationError) as error:
        AgentRunRequest.model_validate(payload)
    assert any(
        item["type"] == "string_type" and item["loc"][-1] == "[key]"
        for item in error.value.errors()
    )


@pytest.mark.parametrize("value", [7, True, 1.5, b"value", None, [], {}, "", " \t\n"])
def test_tool_capability_values_are_strict_nonempty_strings(value):
    payload = request_payload()
    payload["toolCapabilities"] = {"summarize": value}
    with pytest.raises(ValidationError):
        AgentRunRequest.model_validate(payload)


@pytest.mark.parametrize("key", ["", "unknown_tool", "read_session_context"])
def test_capability_map_keys_must_be_allowed_tools(key):
    payload = request_payload()
    payload["toolCapabilities"] = {key: FROZEN_CAPABILITY}
    with pytest.raises(ValidationError):
        AgentRunRequest.model_validate(payload)


def test_learning_capability_map_entries_may_use_allowed_keys():
    payload = request_payload()
    payload["toolCapabilities"] = {"summarize": "opaque-learning-capability"}
    request = AgentRunRequest.model_validate(payload)
    assert request.tool_capabilities == payload["toolCapabilities"]


@pytest.mark.parametrize("capabilities", [{}, {"summarize": FROZEN_CAPABILITY}])
def test_business_tool_requires_its_same_name_capability(capabilities):
    payload = request_payload(business=True)
    payload["toolCapabilities"] = capabilities
    with pytest.raises(ValidationError):
        AgentRunRequest.model_validate(payload)


@pytest.mark.parametrize("capability", ["invalid", signed_claims(aud="other"), signed_claims(role=1)])
def test_business_tool_requires_a_valid_canonical_bound_capability(capability):
    payload = request_payload(business=True)
    payload["toolCapabilities"]["read_session_context"] = capability
    with pytest.raises(ValidationError):
        AgentRunRequest.model_validate(payload)


@pytest.mark.parametrize(
    ("path", "value"),
    [
        (("requestId",), "00000000-0000-4000-8000-000000000003"),
        (("user", "userId"), 8), (("user", "role"), 1),
        (("note", "noteId"), 4), (("sessionId",), 10),
    ],
)
def test_business_request_context_must_match_capability(path, value):
    payload = request_payload(business=True)
    target = payload
    for name in path[:-1]:
        target = target[name]
    target[path[-1]] = value
    with pytest.raises(ValidationError):
        AgentRunRequest.model_validate(payload)


@pytest.mark.parametrize(
    "path", [("user", "userId"), ("user", "role"), ("note", "noteId"), ("sessionId",)]
)
@pytest.mark.parametrize("kind", ["bool", "float", "string"])
def test_run_request_identity_integers_are_not_coerced(path, kind):
    payload = request_payload()
    target = payload
    for name in path[:-1]:
        target = target[name]
    original = target[path[-1]]
    target[path[-1]] = {"bool": bool(original), "float": float(original), "string": str(original)}[kind]
    with pytest.raises(ValidationError):
        AgentRunRequest.model_validate(payload)
