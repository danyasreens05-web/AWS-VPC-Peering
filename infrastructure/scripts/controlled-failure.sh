#!/usr/bin/env bash
# controlled-failure.sh — remove|restore|status
# Removes/restores ONLY the App-B ICMP-from-App-A rule via Terraform.
# Terraform keeps state consistent so restore is exact and idempotent.
# We do NOT use aws ec2 revoke-security-group-ingress because that would
# desync Terraform state and the rule would not be restored on next apply.
set -Eeuo pipefail
source "$(dirname "$0")/lib.sh"

ICMP_RULE_ADDR="aws_vpc_security_group_ingress_rule.app_b_icmp_from_a"
SSH_RULE_ADDR="aws_vpc_security_group_ingress_rule.app_b_ssh"

subcmd="${1:-}"

# Determine current peering value from outputs
get_current_peering() {
  local enabled
  enabled="$(get_output peering_enabled 2>/dev/null || echo 'false')"
  if [[ "$enabled" == "true" ]]; then
    echo "true"
  else
    echo "false"
  fi
}

case "$subcmd" in
  remove)
    confirm "remove-icmp" "Type 'remove-icmp' to remove the App-B ICMP rule:"

    current_peering="$(get_current_peering)"
    log_info "Current enable_peering: $current_peering (preserved)."

    log_info "Planning -target on ICMP rule only…"
    tf plan \
      -var "enable_peering=$current_peering" \
      -var 'app_b_icmp_from_app_a_enabled=false' \
      -target="$ICMP_RULE_ADDR" \
      -out=tfplan

    # Verify the plan changes exactly 1 resource and it is NOT the SSH rule
    plan_json="$(tf show -json tfplan)"
    changes="$(jq -r '.resource_changes[] | select(.change.actions != ["no-op"]) | .address' <<<"$plan_json")"
    change_count="$(echo "$changes" | wc -l | tr -d ' ')"

    if [[ "$change_count" -ne 1 ]]; then
      log_error "ABORT: plan changes $change_count resource(s) — expected exactly 1."
      echo "$changes"
      exit 1
    fi
    if echo "$changes" | grep -q "$SSH_RULE_ADDR"; then
      log_error "ABORT: plan touches the SSH rule — this must never happen."
      exit 1
    fi
    if ! echo "$changes" | grep -q "$ICMP_RULE_ADDR"; then
      log_error "ABORT: plan does not target the ICMP rule."
      exit 1
    fi
    log_ok "Plan changes exactly 1 resource: $ICMP_RULE_ADDR (delete)."

    tf apply tfplan
    log_ok "ICMP rule removed."

    log_info "Running forward ping (expected: 100% loss)…"
    "$SCRIPTS_DIR/test-connectivity.sh" forward || true
    log_warn "Check the forward ping log — 100% loss is expected now."
    ;;

  restore)
    confirm "restore-icmp" "Type 'restore-icmp' to restore the App-B ICMP rule:"

    current_peering="$(get_current_peering)"
    log_info "Current enable_peering: $current_peering (preserved)."

    log_info "Planning -target on ICMP rule only…"
    tf plan \
      -var "enable_peering=$current_peering" \
      -var 'app_b_icmp_from_app_a_enabled=true' \
      -target="$ICMP_RULE_ADDR" \
      -out=tfplan

    # Verify the plan changes exactly 1 resource and it is NOT the SSH rule
    plan_json="$(tf show -json tfplan)"
    changes="$(jq -r '.resource_changes[] | select(.change.actions != ["no-op"]) | .address' <<<"$plan_json")"
    change_count="$(echo "$changes" | wc -l | tr -d ' ')"

    if [[ "$change_count" -ne 1 ]]; then
      log_error "ABORT: plan changes $change_count resource(s) — expected exactly 1."
      echo "$changes"
      exit 1
    fi
    if echo "$changes" | grep -q "$SSH_RULE_ADDR"; then
      log_error "ABORT: plan touches the SSH rule — this must never happen."
      exit 1
    fi
    if ! echo "$changes" | grep -q "$ICMP_RULE_ADDR"; then
      log_error "ABORT: plan does not target the ICMP rule."
      exit 1
    fi
    log_ok "Plan changes exactly 1 resource: $ICMP_RULE_ADDR (create)."

    tf apply tfplan
    log_ok "ICMP rule restored."

    log_info "Running forward ping (expected: 4 replies)…"
    "$SCRIPTS_DIR/test-connectivity.sh" forward || true
    ;;

  status)
    sg_b_id="$(get_output sg_app_b_id 2>/dev/null || true)"
    if [[ -z "$sg_b_id" ]]; then
      log_error "Could not get App-B SG ID from outputs."
      exit 1
    fi
    icmp_rules="$(aws ec2 describe-security-group-rules \
      --filters "Name=group-id,Values=$sg_b_id" \
      --query "SecurityGroupRules[?IpProtocol=='icmp' && FromPort==8].{Cidr:CidrIpv4,Desc:Description}" \
      --output json 2>/dev/null || echo '[]')"
    if [[ "$(jq 'length' <<<"$icmp_rules")" -gt 0 ]]; then
      log_ok "ICMP rule present:"
      jq '.' <<<"$icmp_rules"
    else
      log_warn "ICMP rule is NOT present (controlled-failure active)."
    fi

    ssh_rules="$(aws ec2 describe-security-group-rules \
      --filters "Name=group-id,Values=$sg_b_id" \
      --query "SecurityGroupRules[?IpProtocol=='tcp' && FromPort==22].{Cidr:CidrIpv4,Desc:Description}" \
      --output json 2>/dev/null || echo '[]')"
    log_info "SSH rules on App-B SG:"
    jq '.' <<<"$ssh_rules"
    ;;

  *)
    echo "Usage: $0 {remove|restore|status}"
    exit 1
    ;;
esac
