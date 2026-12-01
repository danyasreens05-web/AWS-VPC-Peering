#!/usr/bin/env bash
# check-prerequisites.sh — verify tooling, AWS auth, key pair, and tfvars.
set -Eeuo pipefail
source "$(dirname "$0")/lib.sh"

problems=()

# ── Commands ───────────────────────────────────────────────────────────────
require_cmd terraform
require_cmd aws
require_cmd jq
require_cmd ssh

log_ok "All required commands are installed."

# ── AWS identity ───────────────────────────────────────────────────────────
identity_json="$(aws sts get-caller-identity --output json 2>/dev/null || true)"
if [[ -z "$identity_json" ]]; then
  problems+=("aws sts get-caller-identity failed — AWS CLI is not authenticated.")
else
  acct="$(jq -r '.Account' <<<"$identity_json")"
  masked="${acct:0:5}****${acct: -4}"
  arn="$(jq -r '.Arn' <<<"$identity_json")"
  log_ok "AWS identity: account $masked (ARN: $arn)"
fi

# ── Region ─────────────────────────────────────────────────────────────────
region="$(aws configure get region 2>/dev/null || true)"
if [[ -z "$region" ]]; then
  problems+=("AWS region is not set. Run: aws configure set region ap-south-1")
else
  log_ok "AWS region: $region"
fi

# ── Key pair ewb-lab ───────────────────────────────────────────────────────
key_check="$(aws ec2 describe-key-pairs --key-names ewb-lab --query 'KeyPairs[0].KeyName' --output text 2>/dev/null || true)"
if [[ "$key_check" != "ewb-lab" ]]; then
  problems+=("Key pair 'ewb-lab' not found in $region. Create it first.")
else
  log_ok "Key pair ewb-lab exists."
fi

# ── terraform.tfvars ───────────────────────────────────────────────────────
if [[ ! -f "$TFVARS_FILE" ]]; then
  problems+=("terraform.tfvars not found at $TFVARS_FILE. Copy terraform.tfvars.example and fill in values.")
else
  student_name="$(grep -E '^\s*student_name\s*=' "$TFVARS_FILE" | sed -E 's/.*=\s*"(.*)"/\1/' || true)"
  if [[ -z "$student_name" || "$student_name" == "your-name-here" ]]; then
    problems+=("student_name is not set or is still the placeholder in terraform.tfvars.")
  else
    log_ok "student_name: $student_name"
  fi

  ip_cidr="$(grep -E '^\s*my_public_ip_cidr\s*=' "$TFVARS_FILE" | sed -E 's/.*=\s*"(.*)"/\1/' || true)"
  if [[ -z "$ip_cidr" ]]; then
    problems+=("my_public_ip_cidr is not set in terraform.tfvars.")
  elif [[ ! "$ip_cidr" =~ ^[0-9.]+/32$ ]]; then
    problems+=("my_public_ip_cidr ($ip_cidr) is not a valid IPv4 /32 CIDR.")
  elif [[ "$ip_cidr" == "0.0.0.0/32" ]]; then
    problems+=("my_public_ip_cidr must not be 0.0.0.0/32.")
  else
    log_ok "my_public_ip_cidr: $ip_cidr"
  fi
fi

# ── Summary ────────────────────────────────────────────────────────────────
if (( ${#problems[@]} > 0 )); then
  log_error "The following problems were found:"
  for p in "${problems[@]}"; do
    printf '  • %s\n' "$p"
  done
  exit 1
fi

log_ok "All prerequisites satisfied."
