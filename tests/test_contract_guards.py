"""Unit tests verifying contract guard regex precision, semantic checks, and validator helpers."""

from __future__ import annotations

import copy
import json
import sys
import unittest
from pathlib import Path

from jsonschema import Draft202012Validator

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import validate_repo  # noqa: E402


def load_json(rel_path: str) -> dict:
    return json.loads((ROOT / rel_path).read_text(encoding="utf-8"))


class ContractGuardTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.exp_schema = load_json(
            "schemas/axr-contract-001/experience-instance.schema.json"
        )
        cls.exp_validator = Draft202012Validator(cls.exp_schema)
        cls.exp_base = load_json(
            "examples/axr-contract-001/valid-experience-instance.json"
        )

        cls.handoff_schema = load_json(
            "schemas/axr-contract-002/continuity-handoff.schema.json"
        )
        cls.handoff_validator = Draft202012Validator(cls.handoff_schema)
        cls.handoff_base = load_json(
            "examples/axr-contract-002/valid-continuity-handoff-radix-to-fluent.json"
        )

    def test_benign_ui_keys_do_not_trigger_false_positives(self) -> None:
        benign_keys = {
            "ariaRole": "dialog",
            "widgetRole": "gridcell",
            "semanticRole": "status",
            "roleLabel": "Reviewer view",
            "searchScope": "open_invoices",
            "layoutScope": "panel",
            "viewScope": "summary",
            "formScope": "header",
            "themeToken": "colorBrandBackground",
            "designToken": "spacingHorizontalM",
            "colorToken": "neutralForeground1",
            "decisionNote": "Clarify unit price",
            "authorName": "Invoice Intake Bot",
            "uiLocale": "en-US",
        }

        exp = copy.deepcopy(self.exp_base)
        exp["nonSensitiveContext"].update(benign_keys)
        self.assertEqual(list(self.exp_validator.iter_errors(exp)), [])

        handoff = copy.deepcopy(self.handoff_base)
        handoff["nonSensitiveProgress"]["nonSensitiveDraftState"].update(benign_keys)
        self.assertEqual(list(self.handoff_validator.iter_errors(handoff)), [])

    def test_disguised_and_nested_authority_keys_are_rejected(self) -> None:
        forbidden_keys = [
            "permissions",
            "user_permissions",
            "permissionScope",
            "role",
            "roles",
            "user_role",
            "roleAssignments",
            "rbacRoles",
            "scope",
            "scopes",
            "auth_scope",
            "oauthScope",
            "grantedScopes",
            "resourceScope",
            "actionScope",
            "token",
            "tokens",
            "accessToken",
            "refreshToken",
            "sessionToken",
            "delegated_auth_token",
            "id_token",
            "csrfToken",
            "rpasToken",
            "auth",
            "authz",
            "authn",
            "delegatedAuth",
            "isAuthorized",
            "isAuthenticated",
            "authorizationDecision",
            "secret",
            "clientSecret",
            "credential",
            "credentials",
            "privilege",
            "jwt",
            "sessionJwt",
            "bearer",
            "apiKey",
            "api_key",
            "rpasDecision",
            "rpasGrant",
            "grantedCapabilities",
            "grantedPermissions",
            "authzShadow",
            "tokenRef",
            "myTokenRef",
            "entitlements",
            "shadowPerm",
        ]

        for key in forbidden_keys:
            with self.subTest(container="ExperienceInstance", key=key):
                exp = copy.deepcopy(self.exp_base)
                exp["nonSensitiveContext"][key] = "redacted-test"
                self.assertTrue(
                    list(self.exp_validator.iter_errors(exp)),
                    f"Expected ExperienceInstance to reject top-level context key {key!r}",
                )

            with self.subTest(container="ContinuityHandoff.nestedArray", key=key):
                handoff = copy.deepcopy(self.handoff_base)
                handoff["nonSensitiveProgress"]["nonSensitiveDraftState"]["nested"] = [
                    {key: "redacted-test"}
                ]
                self.assertTrue(
                    list(self.handoff_validator.iter_errors(handoff)),
                    f"Expected ContinuityHandoff to reject nested draft key {key!r}",
                )

    def test_future_shadow_keys_rejected_while_benign_ui_props_remain_allowed(self) -> None:
        exp = copy.deepcopy(self.exp_base)
        exp["nonSensitiveContext"]["permanentNotice"] = "Invoice review SLA 24h"
        self.assertEqual(list(self.exp_validator.iter_errors(exp)), [])

        for shadow_key in ("authzShadow", "tokenRef", "entitlements", "shadowGrant"):
            bad = copy.deepcopy(exp)
            bad["nonSensitiveContext"][shadow_key] = "shadow-value"
            self.assertTrue(list(self.exp_validator.iter_errors(bad)))

    def test_duplicate_json_keys_rejected(self) -> None:
        with self.assertRaises(ValueError):
            validate_repo.json.loads(
                '{"a": 1, "a": 2}',
                object_pairs_hook=validate_repo._reject_duplicate_keys,
            )

    def test_heading_slugifier(self) -> None:
        self.assertEqual(
            validate_repo.slugify_heading("5. Recommended Evolution Sequence"),
            "5-recommended-evolution-sequence",
        )
        self.assertEqual(
            validate_repo.slugify_heading("AXR-CONTRACT-001 (v0.2)"),
            "axr-contract-001-v02",
        )

    def test_semantic_handoff_invariants(self) -> None:
        bad_scope = copy.deepcopy(self.handoff_base)
        bad_scope["scopeTransition"] = {
            "priorActionClass": "read",
            "targetActionClass": "approve",
            "scopeTransitionKind": "reduced",
        }
        self.assertTrue(
            validate_repo.check_semantic_invariants("ContinuityHandoff", bad_scope)
        )


if __name__ == "__main__":
    unittest.main()
