#!/usr/bin/env bash
# deploy-base.sh — init, fmt-check, validate, plan (no peering), apply.
set -Eeuo pipefail
source "$(dirname "$0")/lib.sh"

log_info "Running terraform init…"
tf init

log_info "Checking formatting (fmt -check)…"
if ! tf fmt -check; then
  log_warn "Formatting issues detected. Run 'terraform fmt' in $TF_DIR and commit."
  exit 1
fi

log_info "Running terraform validate…"
tf validate

log_info "Planning base infrastructure (enable_peering=false)…"
tf plan -var 'enable_peering=false' -out=tfplan

log_info "Plan summary:"
tf show tfplan | grep -E '^(Plan:|No changes|Terraform will)' || true

log_warn "Review the plan above. This will create real AWS resources."
confirm "apply" "Type 'apply' to proceed with deployment:"

log_info "Applying plan…"
tf apply tfplan

log_ok "Base infrastructure deployed."
log_info "Next: run enable-peering.sh after the baseline test."
