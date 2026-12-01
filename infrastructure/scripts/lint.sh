#!/usr/bin/env bash
# lint.sh — run terraform fmt-check, shellcheck (if available), and tsc.
# Does not execute any Terraform apply/destroy or AWS calls.
set -Eeuo pipefail

SCRIPTS_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPTS_DIR/.." && pwd)"
TF_DIR="$PROJECT_ROOT/infrastructure/terraform"
SCRIPTS_INFRA="$PROJECT_ROOT/infrastructure/scripts"

exit_code=0

# ── Terraform fmt check ────────────────────────────────────────────────────
echo "── Terraform fmt -check ──"
if (cd "$TF_DIR" && terraform fmt -check -recursive); then
  echo "  OK: all .tf files formatted correctly."
else
  echo "  FAIL: run 'terraform fmt -recursive' in $TF_DIR"
  exit_code=1
fi

# ── Terraform validate ─────────────────────────────────────────────────────
echo "── Terraform validate ──"
if (cd "$TF_DIR" && terraform init -backend=false -input=false >/dev/null 2>&1 && terraform validate); then
  echo "  OK: terraform validate passed."
else
  echo "  FAIL: terraform validate failed."
  exit_code=1
fi

# ── Shellcheck (if installed) ──────────────────────────────────────────────
echo "── Shellcheck ──"
if command -v shellcheck >/dev/null 2>&1; then
  if shellcheck -x "$SCRIPTS_INFRA"/*.sh "$SCRIPTS_DIR/lint.sh"; then
    echo "  OK: shellcheck passed."
  else
    echo "  FAIL: shellcheck found issues."
    exit_code=1
  fi
else
  echo "  SKIP: shellcheck not installed."
fi

# ── Bash syntax check (fallback if no shellcheck) ──────────────────────────
if ! command -v shellcheck >/dev/null 2>&1; then
  echo "── Bash syntax check ──"
  syntax_ok=true
  for f in "$SCRIPTS_INFRA"/*.sh "$SCRIPTS_DIR/lint.sh"; do
    if ! bash -n "$f"; then
      echo "  FAIL: syntax error in $f"
      syntax_ok=false
      exit_code=1
    fi
  done
  if $syntax_ok; then
    echo "  OK: all scripts pass bash -n."
  fi
fi

# ── TypeScript typecheck ───────────────────────────────────────────────────
echo "── TypeScript typecheck ──"
if (cd "$PROJECT_ROOT" && npx tsc --noEmit 2>&1); then
  echo "  OK: tsc --noEmit passed."
else
  echo "  FAIL: tsc --noEmit found errors."
  exit_code=1
fi

echo ""
if [[ "$exit_code" -eq 0 ]]; then
  echo "All lint checks passed."
else
  echo "Lint checks failed (exit $exit_code)."
fi
exit "$exit_code"
