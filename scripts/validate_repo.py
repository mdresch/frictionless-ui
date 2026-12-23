"""Validate AXR JSON Schemas, positive/negative examples, formatting, and Markdown links/anchors."""

from __future__ import annotations

import argparse
from datetime import datetime
import json
import re
import sys
from pathlib import Path
from typing import Any

from jsonschema import Draft202012Validator, ValidationError

ROOT = Path(__file__).resolve().parent.parent

SCHEMA_MAP: dict[tuple[str, str], Path] = {
    ("axr-contract-001", "ProviderManifest"): ROOT
    / "schemas"
    / "axr-contract-001"
    / "provider-manifest.schema.json",
    ("axr-contract-001", "ExperienceInstance"): ROOT
    / "schemas"
    / "axr-contract-001"
    / "experience-instance.schema.json",
    ("axr-contract-001", "AuthorizationDecision"): ROOT
    / "schemas"
    / "axr-contract-001"
    / "authorization-decision.schema.json",
    ("axr-contract-001", "OutcomeEvidence"): ROOT
    / "schemas"
    / "axr-contract-001"
    / "outcome-evidence.schema.json",
    ("axr-contract-001", "ScreenLayout"): ROOT
    / "schemas"
    / "axr-contract-001"
    / "screen-layout.schema.json",
    ("axr-contract-002", "ContinuityHandoff"): ROOT
    / "schemas"
    / "axr-contract-002"
    / "continuity-handoff.schema.json",
}

ACTION_RANK: dict[str, int] = {
    "read": 0,
    "draft": 1,
    "mutate": 2,
    "approve": 3,
    "admin": 4,
}

LINK_RE = re.compile(r"(?<!!)\[[^\]]+\]\(([^)\s]+)\)")
HEADING_RE = re.compile(r"^#{1,6}\s+(.+?)\s*$")
INLINE_LINK_RE = re.compile(r"\[([^\]]+)\]\([^)]+\)")
FENCE_RE = re.compile(r"```.*?```", re.DOTALL)
UNSAFE_LAYOUT_STR_RE = re.compile(
    r"<script\b|javascript:|<\s*[a-z][^>]*\son[a-z]+\s*=|\bon(?:abort|afterprint|beforeunload|blur|change|click|contextmenu|copy|cut|dblclick|drag|drop|error|focus|focusin|focusout|hashchange|input|invalid|keydown|keypress|keyup|load|message|mousedown|mouseenter|mouseleave|mousemove|mouseout|mouseover|mouseup|paste|pointerdown|pointerup|popstate|reset|resize|scroll|select|submit|toggle|touchstart|touchend|unload|wheel)\s*=|document\.cookie",
    re.IGNORECASE,
)


def _find_unsafe_strings(value: Any) -> list[str]:
    if isinstance(value, str):
        return [value] if UNSAFE_LAYOUT_STR_RE.search(value) else []
    if isinstance(value, list):
        hits: list[str] = []
        for item in value:
            hits.extend(_find_unsafe_strings(item))
        return hits
    if isinstance(value, dict):
        hits = []
        for val in value.values():
            hits.extend(_find_unsafe_strings(val))
        return hits
    return []


def _reject_duplicate_keys(pairs: list[tuple[str, Any]]) -> dict[str, Any]:
    obj: dict[str, Any] = {}
    for key, value in pairs:
        if key in obj:
            raise ValueError(f"Duplicate JSON key: {key!r}")
        obj[key] = value
    return obj


def load_json(path: Path, check_format: bool = False) -> Any:
    """Load JSON content from disk, rejecting duplicate keys and optional style issues."""
    raw = path.read_text(encoding="utf-8")
    if check_format:
        normalized = raw.replace("\r\n", "\n")
        if not normalized.endswith("\n"):
            raise ValueError(f"Missing trailing newline in {path.relative_to(ROOT)}")
        for line_no, line in enumerate(normalized.splitlines(), start=1):
            if "\t" in line:
                raise ValueError(
                    f"Tab character found in {path.relative_to(ROOT)}:{line_no}"
                )
            if line != line.rstrip(" "):
                raise ValueError(
                    f"Trailing whitespace in {path.relative_to(ROOT)}:{line_no}"
                )
    return json.loads(raw, object_pairs_hook=_reject_duplicate_keys)


def parse_iso8601(value: str) -> datetime:
    """Parse RFC 3339 / ISO-8601 timestamp string."""
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


def check_semantic_invariants(object_type: str, payload: dict[str, Any]) -> list[str]:
    """Evaluate cross-field temporal, fallback, and scope-transition invariants."""
    errors: list[str] = []

    if object_type == "ProviderManifest":
        fallback_slot = payload.get("supportedFallbackSlot")
        caps = {cap.get("capabilityId"): cap for cap in payload.get("capabilities", [])}
        target_cap = caps.get(fallback_slot)
        if not target_cap:
            errors.append(
                f"supportedFallbackSlot {fallback_slot!r} not declared in capabilities"
            )
        elif not target_cap.get("supportsNonSensitiveFallback"):
            errors.append(
                f"supportedFallbackSlot {fallback_slot!r} must set supportsNonSensitiveFallback=true"
            )

    elif object_type == "AuthorizationDecision":
        issued = parse_iso8601(payload["issuedAt"])
        expires = parse_iso8601(payload["expiresAt"])
        if expires <= issued:
            errors.append("AuthorizationDecision expiresAt must be strictly after issuedAt")

    elif object_type == "OutcomeEvidence":
        executed = parse_iso8601(payload["provenance"]["executedAt"])
        verified = parse_iso8601(payload["verifiedAt"])
        if verified < executed:
            errors.append("OutcomeEvidence verifiedAt must not precede provenance.executedAt")

    elif object_type == "ContinuityHandoff":
        created = parse_iso8601(payload["createdAt"])
        expires = parse_iso8601(payload["expiresAt"])
        if expires <= created:
            errors.append("ContinuityHandoff expiresAt must be strictly after createdAt")

        freshness = payload["contextFreshness"]
        captured = parse_iso8601(freshness["contextCapturedAt"])
        ctx_expires = parse_iso8601(freshness["contextExpiresAt"])
        if ctx_expires < captured:
            errors.append("contextExpiresAt must not precede contextCapturedAt")
        if ctx_expires <= created and freshness["contextState"] != "expired_requires_recollection":
            errors.append(
                "Context already expired at handoff creation must declare contextState='expired_requires_recollection'"
            )

        scope = payload["scopeTransition"]
        prior_rank = ACTION_RANK[scope["priorActionClass"]]
        target_rank = ACTION_RANK[scope["targetActionClass"]]
        kind = scope["scopeTransitionKind"]

        if kind == "reduced" and target_rank >= prior_rank:
            errors.append("scopeTransitionKind='reduced' requires targetActionClass < priorActionClass")
        elif kind == "unchanged" and target_rank != prior_rank:
            errors.append("scopeTransitionKind='unchanged' requires targetActionClass == priorActionClass")
        elif kind == "escalated_requires_reauth" and target_rank <= prior_rank:
            errors.append("scopeTransitionKind='escalated_requires_reauth' requires targetActionClass > priorActionClass")

        if payload["preservedIntent"]["actionClass"] != scope["targetActionClass"]:
            errors.append(
                "preservedIntent.actionClass must match scopeTransition.targetActionClass"
            )

    elif object_type == "ScreenLayout":
        if _find_unsafe_strings(payload):
            errors.append("ScreenLayout contains unsafe script or inline handler markup")
        if payload.get("layoutMode") == "multi_column":
            tracks = payload.get("layoutTracks")
            if not isinstance(tracks, list) or len(tracks) < 2:
                errors.append(
                    "ScreenLayout layoutMode='multi_column' requires at least 2 layoutTracks"
                )
        for idx, block in enumerate(payload.get("blocks", [])):
            btype = block.get("type")
            if btype == "data_table":
                col_count = len(block.get("columns", []))
                for row_idx, row in enumerate(block.get("rows", [])):
                    if len(row.get("cells", [])) != col_count:
                        errors.append(
                            f"blocks[{idx}].rows[{row_idx}].cells length must match columns length ({col_count})"
                        )
            elif btype == "controls_bar":
                if block["sliderMax"] <= block["sliderMin"]:
                    errors.append(
                        f"blocks[{idx}] sliderMax must be greater than sliderMin"
                    )

    return errors


def validate_schemas(check_format: bool) -> dict[Path, Draft202012Validator]:
    """Verify all schema files parse and conform to Draft 2020-12."""
    validators: dict[Path, Draft202012Validator] = {}
    schema_files = sorted((ROOT / "schemas").rglob("*.schema.json"))
    if not schema_files:
        raise RuntimeError("No schema files found under schemas/.")

    for schema_path in schema_files:
        schema = load_json(schema_path, check_format=check_format)
        Draft202012Validator.check_schema(schema)
        validators[schema_path] = Draft202012Validator(schema)
        print(f"[OK] Schema valid: {schema_path.relative_to(ROOT).as_posix()}")

    return validators


def validate_examples(
    validators: dict[Path, Draft202012Validator], check_format: bool
) -> None:
    """Validate positive examples pass and negative examples fail as expected."""
    example_files = sorted((ROOT / "examples").rglob("*.json"))
    if not example_files:
        raise RuntimeError("No example files found under examples/.")

    valid_count = 0
    invalid_count = 0

    for example_path in example_files:
        contract_dir = example_path.parent.name
        payload = load_json(example_path, check_format=check_format)
        object_type = payload.get("objectType")
        key = (contract_dir, object_type)

        if key not in SCHEMA_MAP:
            raise RuntimeError(
                f"Unmapped example {example_path.relative_to(ROOT)} (key={key})"
            )

        schema_path = SCHEMA_MAP[key]
        validator = validators[schema_path]
        rel = example_path.relative_to(ROOT).as_posix()

        schema_errors = sorted(
            validator.iter_errors(payload),
            key=lambda err: [str(part) for part in err.path],
        )
        semantic_issues = (
            [] if schema_errors else check_semantic_invariants(object_type, payload)
        )
        total_errors = len(schema_errors) + len(semantic_issues)

        if example_path.name.startswith("valid-"):
            if total_errors > 0:
                detail = schema_errors[0].message if schema_errors else semantic_issues[0]
                raise ValidationError(f"Valid example failed ({rel}): {detail}")
            valid_count += 1
            print(f"[OK] Valid example passed: {rel}")
        elif example_path.name.startswith("invalid-"):
            if total_errors == 0:
                raise AssertionError(
                    f"Negative example unexpectedly passed validation: {rel}"
                )
            invalid_count += 1
            print(
                f"[OK] Invalid example rejected ({total_errors} error(s)): {rel}"
            )
        else:
            raise RuntimeError(
                f"Example filename must start with 'valid-' or 'invalid-': {rel}"
            )

    if valid_count == 0 or invalid_count == 0:
        raise RuntimeError(
            f"Expected both valid and invalid examples (found valid={valid_count}, invalid={invalid_count})."
        )


def slugify_heading(raw_heading: str) -> str:
    """Compute a GitHub-style Markdown anchor slug for a heading."""
    clean = INLINE_LINK_RE.sub(r"\1", raw_heading).replace("`", "").strip().lower()
    clean = re.sub(r"[^\w\s-]", "", clean)
    return clean.replace(" ", "-")


def collect_anchors(md_path: Path) -> set[str]:
    """Extract all GitHub-style heading anchors from a Markdown file outside fenced blocks."""
    text = FENCE_RE.sub("", md_path.read_text(encoding="utf-8"))
    anchors: set[str] = set()
    counts: dict[str, int] = {}
    for line in text.splitlines():
        match = HEADING_RE.match(line)
        if not match:
            continue
        base = slugify_heading(match.group(1))
        count = counts.get(base, 0)
        counts[base] = count + 1
        anchors.add(base if count == 0 else f"{base}-{count}")
    return anchors


def validate_markdown_links() -> None:
    """Verify every relative Markdown file link and #anchor resolves cleanly."""
    md_files = [
        ROOT / "README.md",
        *sorted((ROOT / "docs").rglob("*.md")),
        ROOT / "schemas" / "README.md",
        ROOT / "poc" / "axr-poc-001" / "README.md",
    ]
    anchor_cache: dict[Path, set[str]] = {}

    for md_path in md_files:
        text = FENCE_RE.sub("", md_path.read_text(encoding="utf-8"))
        for match in LINK_RE.finditer(text):
            raw_target = match.group(1)
            if raw_target.startswith(("http://", "https://", "mailto:")):
                continue

            if "#" in raw_target:
                file_part, anchor = raw_target.split("#", 1)
            else:
                file_part, anchor = raw_target, ""

            target_path = md_path if not file_part else (md_path.parent / file_part).resolve()
            if not target_path.exists():
                raise FileNotFoundError(
                    f"Broken relative link in {md_path.relative_to(ROOT)}: {raw_target}"
                )

            if anchor and target_path.is_file() and target_path.suffix.lower() == ".md":
                if target_path not in anchor_cache:
                    anchor_cache[target_path] = collect_anchors(target_path)
                if anchor not in anchor_cache[target_path]:
                    raise ValueError(
                        f"Broken anchor '#{anchor}' in {md_path.relative_to(ROOT)} -> {target_path.relative_to(ROOT)}"
                    )

        print(f"[OK] Links & anchors verified: {md_path.relative_to(ROOT).as_posix()}")


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate FUI schemas, fixtures, and docs.")
    parser.add_argument(
        "--check-format",
        action="store_true",
        help="Enforce JSON trailing newlines, no tabs, and no trailing whitespace.",
    )
    args = parser.parse_args()

    try:
        validators = validate_schemas(check_format=args.check_format)
        validate_examples(validators, check_format=args.check_format)
        validate_markdown_links()
    except (
        ValidationError,
        AssertionError,
        OSError,
        RuntimeError,
        ValueError,
        json.JSONDecodeError,
    ) as exc:
        print(f"[FAIL] {exc}", file=sys.stderr)
        return 1

    print("\nAll AXR schemas, examples, and documentation links/anchors passed validation.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
