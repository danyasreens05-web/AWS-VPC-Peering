#!/usr/bin/env bash
# lib.sh — shared helpers for all EWB-VPC-Peering scripts.
# Sourced, never executed directly.

set -Eeuo pipefail

# ── Paths ──────────────────────────────────────────────────────────────────
SCRIPTS_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPTS_DIR/../.." && pwd)"
TF_DIR="$(cd "$SCRIPTS_DIR/../terraform" && pwd)"
EVIDENCE_DIR="$PROJECT_ROOT/evidence"
TFVARS_FILE="$TF_DIR/terraform.tfvars"

# ── Colours ────────────────────────────────────────────────────────────────
if [[ -t 1 ]]; then
  C_RED=$'\033[31m'
  C_GREEN=$'\033[32m'
  C_YELLOW=$'\033[33m'
  C_CYAN=$'\033[36m'
  C_BOLD=$'\033[1m'
  C_RESET=$'\033[0m'
else
  C_RED=""
  C_GREEN=""
  C_YELLOW=""
  C_CYAN=""
  C_BOLD=""
  C_RESET=""
fi

log_info()  { printf '%s[INFO]%s  %s\n'  "$C_CYAN"   "$C_RESET" "$*"; }
log_ok()    { printf '%s[OK]%s    %s\n'  "$C_GREEN"  "$C_RESET" "$*"; }
log_warn()  { printf '%s[WARN]%s  %s\n'  "$C_YELLOW" "$C_RESET" "$*"; }
log_error() { printf '%s[ERROR]%s %s\n' "$C_RED"     "$C_RESET" "$*"; }

# ── Global error trap ──────────────────────────────────────────────────────
on_error() {
  local exit_code=$?
  local line=${1:-unknown}
  log_error "Script failed at line $line with exit code $exit_code."
  exit "$exit_code"
}
trap 'on_error $LINENO' ERR

# ── Command checks ─────────────────────────────────────────────────────────
require_cmd() {
  local cmd="$1"
  if ! command -v "$cmd" >/dev/null 2>&1; then
    log_error "Required command not found: $cmd"
    exit 1
  fi
}

# ── Confirm: requires the user to type an exact word ───────────────────────
confirm() {
  local word="$1"
  local prompt="${2:-Type the word to confirm:}"
  local answer=""
  printf '%s%s%s ' "$C_BOLD" "$prompt" "$C_RESET"
  read -r answer
  if [[ "$answer" != "$word" ]]; then
    log_warn "Confirmation failed (expected: $word). Aborting."
    exit 1
  fi
}

# ── Terraform wrapper ──────────────────────────────────────────────────────
tf() {
  (cd "$TF_DIR" && terraform "$@")
}

# Read a single output value (raw string, no quotes).
get_output() {
  local name="$1"
  tf output -raw "$name" 2>/dev/null
}

# ── AWS helpers ────────────────────────────────────────────────────────────
AWS_REGION="${AWS_REGION:-ap-south-1}"
export AWS_REGION

# Tag filter string used across scripts.
TAG_FILTER="Name=tag:Project,Values=EWB-VPC-Peering"
