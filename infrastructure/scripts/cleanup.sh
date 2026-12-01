#!/usr/bin/env bash
# cleanup.sh — destroy all Terraform-managed resources and check for leftovers.
set -Eeuo pipefail
source "$(dirname "$0")/lib.sh"

log_warn "This will DESTROY all resources tagged Project=EWB-VPC-Peering."
log_warn "Save your evidence first (terminal logs, inventory, screenshots)."

# ── Show what's in state ───────────────────────────────────────────────────
log_info "Resources in Terraform state:"
tf state list || true

echo ""
log_info "Tagged AWS resources (Project=EWB-VPC-Peering):"
aws ec2 describe-instances --filters "$TAG_FILTER" \
  --query 'Reservations[].Instances[].[Tags[?Key==`Name`].Value|[0],InstanceId,State.Name]' \
  --output table 2>/dev/null || true
aws ec2 describe-vpcs --filters "$TAG_FILTER" \
  --query 'Vpcs[].[Tags[?Key==`Name`].Value|[0],VpcId,CidrBlock,State]' \
  --output table 2>/dev/null || true

# ── Confirm ────────────────────────────────────────────────────────────────
echo ""
log_warn "Review the resources above. This cannot be undone."
confirm "destroy" "Type 'destroy' to destroy all resources:"

# ── Destroy via Terraform only (no AWS CLI delete) ─────────────────────────
log_info "Planning destroy…"
tf plan -destroy -out=tfplan-destroy

log_info "Destroy plan summary:"
tf show tfplan-destroy | grep -E '^(Plan:|Terraform will)' || true

log_info "Destroying…"
tf apply tfplan-destroy

log_ok "Terraform destroy complete."

# ── Check for leftovers ────────────────────────────────────────────────────
echo ""
log_info "Checking for leftover tagged resources…"
leftover_inst="$(aws ec2 describe-instances --filters "$TAG_FILTER" \
  --query 'Reservations[].Instances[].[Tags[?Key==`Name`].Value|[0],InstanceId]' \
  --output text 2>/dev/null || true)"
if [[ -n "$leftover_inst" ]]; then
  log_warn "Leftover EC2 instances: $leftover_inst"
else
  log_ok "No leftover EC2 instances."
fi

leftover_vpcs="$(aws ec2 describe-vpcs --filters "$TAG_FILTER" \
  --query 'Vpcs[].VpcId' --output text 2>/dev/null || true)"
if [[ -n "$leftover_vpcs" ]]; then
  log_warn "Leftover VPCs: $leftover_vpcs"
else
  log_ok "No leftover VPCs."
fi

# Unattached EBS volumes
unattached_vols="$(aws ec2 describe-volumes --filters "Name=status,Values=available" \
  --query 'Volumes[].[VolumeId,Size,State]' --output text 2>/dev/null || true)"
if [[ -n "$unattached_vols" ]]; then
  log_warn "Unattached EBS volumes found (not necessarily from this project):"
  echo "$unattached_vols"
else
  log_ok "No unattached EBS volumes."
fi

# Elastic IPs
eips="$(aws ec2 describe-addresses --query 'Addresses[?AssociationId==null].[PublicIp,AllocationId]' \
  --output text 2>/dev/null || true)"
if [[ -n "$eips" ]]; then
  log_warn "Unassociated Elastic IPs:"
  echo "$eips"
else
  log_ok "No unassociated Elastic IPs."
fi

# Snapshots
snapshots="$(aws ec2 describe-snapshots --owner-ids self \
  --query 'Snapshots[].[SnapshotId,StartTime,VolumeSize]' \
  --output text 2>/dev/null | head -5 || true)"
if [[ -n "$snapshots" ]]; then
  log_warn "Recent snapshots (review if any belong to this project):"
  echo "$snapshots"
fi

# ── Key pair suggestion (NOT executed) ─────────────────────────────────────
echo ""
log_info "Suggestion (NOT executed): if you no longer need the key pair:"
log_info "  aws ec2 delete-key-pair --key-name ewb-lab"
log_info "Only run this if no other project uses the ewb-lab key."

echo ""
log_warn "Reminder: check the AWS Billing console to confirm charges stop."
log_ok "Cleanup complete."
