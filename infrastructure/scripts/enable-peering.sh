#!/usr/bin/env bash
# enable-peering.sh — enable peering; abort if any instance is replaced/deleted.
set -Eeuo pipefail
source "$(dirname "$0")/lib.sh"

# ── Require phase 1 to exist ───────────────────────────────────────────────
vpc_a_id="$(get_output vpc_a_id 2>/dev/null || true)"
if [[ -z "$vpc_a_id" ]]; then
  log_error "No base infrastructure found. Run deploy-base.sh first."
  exit 1
fi
log_ok "Phase 1 infrastructure detected (VPC A: $vpc_a_id)."

# ── Plan with peering enabled ──────────────────────────────────────────────
log_info "Planning with enable_peering=true…"
tf plan -var 'enable_peering=true' -out=tfplan

# ── Parse JSON plan: abort if any aws_instance has delete or replace ───────
plan_json="$(tf show -json tfplan)"
instance_actions="$(jq -r '
  .resource_changes[]
  | select(.type == "aws_instance")
  | "\(.name): \(.change.actions | join(","))"
' <<<"$plan_json")"

if [[ -n "$instance_actions" ]]; then
  bad=""
  while IFS= read -r line; do
    actions="$(echo "$line" | sed 's/.*: //')"
    if [[ "$actions" == *delete* || "$actions" == *replace* ]]; then
      bad+="$line"$'\n'
    fi
  done <<<"$instance_actions"
  if [[ -n "$bad" ]]; then
    log_error "ABORT: enabling peering would delete or replace instances:"
    printf '%s' "$bad"
    log_error "Enabling peering must never touch instances."
    exit 1
  fi
fi
log_ok "No instance replace/delete actions detected."

log_warn "Enabling peering will create a VPC peering connection and 3 routes."
confirm "enable-peering" "Type 'enable-peering' to proceed:"

log_info "Applying peering plan…"
tf apply tfplan

# ── Verify peering is active and routes point to the pcx ───────────────────
sleep 5
peer_id="$(get_output peering_id 2>/dev/null || true)"
if [[ -z "$peer_id" ]]; then
  log_error "peering_id output is empty after apply."
  exit 1
fi
log_info "Peering ID: $peer_id"

peer_status="$(aws ec2 describe-vpc-peering-connections \
  --vpc-peering-connection-ids "$peer_id" \
  --query 'VpcPeeringConnections[0].Status.Code' --output text 2>/dev/null || true)"

if [[ "$peer_status" == "active" ]]; then
  log_ok "Peering status: active"
else
  log_error "Peering status is '$peer_status' — expected 'active'."
  exit 1
fi

# Check all 3 route tables have a route to the peer
fail=0
for rt_name in ewb-rt-a-public ewb-rt-a-private ewb-rt-b-private; do
  rt_id="$(aws ec2 describe-route-tables --filters "Name=tag:Name,Values=$rt_name" "$TAG_FILTER" \
    --query 'RouteTables[0].RouteTableId' --output text 2>/dev/null || true)"
  if [[ -z "$rt_id" ]]; then
    log_error "Route table $rt_name not found."
    fail=1
    continue
  fi
  route_state="$(aws ec2 describe-route-tables --route-table-ids "$rt_id" \
    --query "Routes[?VpcPeeringConnectionId=='$peer_id'].State" --output text 2>/dev/null || true)"
  if [[ "$route_state" == "active" ]]; then
    log_ok "$rt_name: peer route active"
  else
    log_error "$rt_name: peer route state is '$route_state' (expected active)."
    fail=1
  fi
done

if [[ "$fail" -ne 0 ]]; then
  exit 1
fi

log_ok "Peering enabled and verified. Run validate-network.sh next."
