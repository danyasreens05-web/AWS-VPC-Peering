#!/usr/bin/env bash
# validate-network.sh — verify infrastructure matches the plan via AWS CLI.
set -Eeuo pipefail
source "$(dirname "$0")/lib.sh"

PASS=0
FAIL=0
SKIP=0

pass() { log_ok "PASS: $1"; PASS=$((PASS+1)); }
fail() { log_error "FAIL: $1"; FAIL=$((FAIL+1)); }
skip() { log_warn "SKIP: $1"; SKIP=$((SKIP+1)); }

# ── Instances ──────────────────────────────────────────────────────────────
instances_json="$(aws ec2 describe-instances --filters "$TAG_FILTER" \
  --query 'Reservations[].Instances[].[Tags[?Key==`Name`].Value|[0],InstanceId,State.Name,PrivateIpAddress,PublicIpAddress]' \
  --output json 2>/dev/null || echo '[]')"

declare -A inst_state inst_priv inst_pub
while IFS=$'\t' read -r name id state priv pub; do
  inst_state["$name"]="$state"
  inst_priv["$name"]="$priv"
  inst_pub["$name"]="${pub:-none}"
done < <(jq -r '.[] | @tsv' <<<"$instances_json")

for n in ewb-bastion ewb-app-a ewb-app-b; do
  if [[ -z "${inst_state[$n]:-}" ]]; then
    fail "Instance $n not found."
  else
    pass "Instance $n exists (state=${inst_state[$n]}, ip=${inst_priv[$n]})."
  fi
done

[[ "${inst_pub[ewb-app-a]:-none}" == "none" ]] && pass "App-A has no public IP." || fail "App-A has public IP: ${inst_pub[ewb-app-a]}"
[[ "${inst_pub[ewb-app-b]:-none}" == "none" ]] && pass "App-B has no public IP." || fail "App-B has public IP: ${inst_pub[ewb-app-b]}"
[[ "${inst_pub[ewb-bastion]:-none}" != "none" ]] && pass "Bastion has a public IP." || fail "Bastion has no public IP."

# ── Peering ────────────────────────────────────────────────────────────────
peer_id="$(get_output peering_id 2>/dev/null || true)"
if [[ -z "$peer_id" || "$peer_id" == "null" ]]; then
  skip "Peering: not enabled (phase 1)."
else
  peer_status="$(aws ec2 describe-vpc-peering-connections \
    --vpc-peering-connection-ids "$peer_id" \
    --query 'VpcPeeringConnections[0].Status.Code' --output text 2>/dev/null || true)"
  [[ "$peer_status" == "active" ]] && pass "Peering is active." || fail "Peering status: $peer_status (expected active)."
fi

# ── Route tables ───────────────────────────────────────────────────────────
for rt_name in ewb-rt-a-public ewb-rt-a-private ewb-rt-b-private; do
  rt_json="$(aws ec2 describe-route-tables --filters "Name=tag:Name,Values=$rt_name" "$TAG_FILTER" --output json 2>/dev/null || echo '{"RouteTables":[]}')"
  rt_count="$(jq '.RouteTables | length' <<<"$rt_json")"
  if [[ "$rt_count" -eq 0 ]]; then
    fail "Route table $rt_name not found."
    continue
  fi
  pass "Route table $rt_name exists."
  # Check associations
  assoc_count="$(jq '.RouteTables[0].Associations | length' <<<"$rt_json")"
  [[ "$assoc_count" -ge 1 ]] && pass "$rt_name has $assoc_count association(s)." || fail "$rt_name has no associations."
done

# ── Security groups ────────────────────────────────────────────────────────
sg_json="$(aws ec2 describe-security-groups --filters "$TAG_FILTER" \
  --query 'SecurityGroups[].[GroupName,GroupId,IpPermissions]' --output json 2>/dev/null || echo '[]')"

# Bastion SSH source must be /32
bastion_ssh_src="$(jq -r '.[] | select(.[0]=="ewb-sg-bastion") | .[2][] | select(.FromPort==22 and .ToPort==22) | .IpRanges[].CidrIp' <<<"$sg_json" 2>/dev/null || true)"
if [[ "$bastion_ssh_src" =~ ^[0-9.]+/32$ && "$bastion_ssh_src" != "0.0.0.0/32" ]]; then
  pass "Bastion SSH source is /32 ($bastion_ssh_src)."
else
  fail "Bastion SSH source is '$bastion_ssh_src' — expected a /32 that is not 0.0.0.0/32."
fi

# App SSH sources must be 10.10.1.10/32
for sg in ewb-sg-app-a ewb-sg-app-b; do
  app_ssh_src="$(jq -r --arg sg "$sg" '.[] | select(.[0]==$sg) | .[2][] | select(.FromPort==22 and .ToPort==22) | .IpRanges[].CidrIp' <<<"$sg_json" 2>/dev/null || true)"
  [[ "$app_ssh_src" == "10.10.1.10/32" ]] && pass "$sg SSH source is 10.10.1.10/32." || fail "$sg SSH source is '$app_ssh_src' — expected 10.10.1.10/32."
done

# ICMP type 8 only from the other app
app_a_icmp_src="$(jq -r '.[] | select(.[0]=="ewb-sg-app-a") | .[2][] | select(.IpProtocol=="icmp" and .FromPort==8) | .IpRanges[].CidrIp' <<<"$sg_json" 2>/dev/null || true)"
[[ "$app_a_icmp_src" == "10.20.1.10/32" ]] && pass "App-A ICMP source is 10.20.1.10/32." || fail "App-A ICMP source is '$app_a_icmp_src' — expected 10.20.1.10/32."

app_b_icmp_src="$(jq -r '.[] | select(.[0]=="ewb-sg-app-b") | .[2][] | select(.IpProtocol=="icmp" and .FromPort==8) | .IpRanges[].CidrIp' <<<"$sg_json" 2>/dev/null || true)"
[[ "$app_b_icmp_src" == "10.10.2.10/32" ]] && pass "App-B ICMP source is 10.10.2.10/32." || fail "App-B ICMP source is '$app_b_icmp_src' — expected 10.10.2.10/32."

# ── IGW only on VPC A ──────────────────────────────────────────────────────
vpc_a_id="$(get_output vpc_a_id 2>/dev/null || true)"
vpc_b_id="$(get_output vpc_b_id 2>/dev/null || true)"
igws="$(aws ec2 describe-internet-gateways --filters "$TAG_FILTER" \
  --query 'InternetGateways[].Attachments[].VpcId' --output text 2>/dev/null || true)"
if grep -qw "$vpc_b_id" <<<"$igws" 2>/dev/null; then
  fail "An IGW is attached to VPC B — VPC B must not have an IGW."
else
  pass "No IGW on VPC B."
fi

# ── No NAT ─────────────────────────────────────────────────────────────────
nat_count="$(aws ec2 describe-nat-gateways --filter "$TAG_FILTER" \
  --query 'NatGateways | length(@)' --output text 2>/dev/null || echo '0')"
[[ "$nat_count" == "0" ]] && pass "No NAT gateways." || fail "Found $nat_count NAT gateway(s) — none expected."

# ── Summary ────────────────────────────────────────────────────────────────
echo ""
log_info "Summary: $PASS PASS, $FAIL FAIL, $SKIP SKIP"
if (( FAIL > 0 )); then
  exit 1
fi
log_ok "All checks passed."
