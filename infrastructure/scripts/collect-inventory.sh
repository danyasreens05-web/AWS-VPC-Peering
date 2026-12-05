#!/usr/bin/env bash
# collect-inventory.sh — gather live AWS state into evidence/inventory/*.json
set -Eeuo pipefail
source "$(dirname "$0")/lib.sh"

require_cmd jq

mkdir -p "$EVIDENCE_DIR/inventory"
timestamp="$(date -u +%Y%m%dT%H%M%SZ)"

# Determine phase from peering output
peer_id="$(get_output peering_id 2>/dev/null || true)"
if [[ -n "$peer_id" && "$peer_id" != "null" ]]; then
  phase="peering"
else
  phase="base"
fi

region="$(get_output region 2>/dev/null || echo "$AWS_REGION")"

# ── VPCs ───────────────────────────────────────────────────────────────────
vpcs="$(aws ec2 describe-vpcs --filters "$TAG_FILTER" --output json 2>/dev/null)"
vpc_arr="$(jq -r '[.Vpcs[] | {
  name: (.Tags[]? | select(.Key=="Name") | .Value),
  id: .VpcId,
  cidr: .CidrBlock,
  state: .State
}]' <<<"$vpcs")"

# ── Subnets ────────────────────────────────────────────────────────────────
subnets="$(aws ec2 describe-subnets --filters "$TAG_FILTER" --output json 2>/dev/null)"
subnet_arr="$(jq -r '[.Subnets[] | {
  name: (.Tags[]? | select(.Key=="Name") | .Value),
  id: .SubnetId,
  vpcId: .VpcId,
  cidr: .CidrBlock,
  az: .AvailabilityZone,
  mapPublicIpOnLaunch: .MapPublicIpOnLaunch
}]' <<<"$subnets")"

# ── Internet Gateways ──────────────────────────────────────────────────────
igws="$(aws ec2 describe-internet-gateways --filters "$TAG_FILTER" --output json 2>/dev/null)"
igw_arr="$(jq -r '[.InternetGateways[] | {
  name: (.Tags[]? | select(.Key=="Name") | .Value),
  id: .InternetGatewayId,
  attachedVpcId: (.Attachments[0].VpcId // null),
  state: (.Attachments[0].State // "detached")
}]' <<<"$igws")"

# ── Route Tables ───────────────────────────────────────────────────────────
rts="$(aws ec2 describe-route-tables --filters "$TAG_FILTER" --output json 2>/dev/null)"
rt_arr="$(jq -r '[.RouteTables[] | {
  name: (.Tags[]? | select(.Key=="Name") | .Value),
  id: .RouteTableId,
  vpcId: .VpcId,
  associatedSubnetIds: [(.Associations[]? | select(.SubnetId != null) | .SubnetId)],
  routes: [.Routes[] | {
    destination: .DestinationCidrBlock,
    target: (.GatewayId // .VpcPeeringConnectionId // .NatGatewayId // "local"),
    state: (.State // "active")
  }]
}]' <<<"$rts")"

# ── Security Groups ────────────────────────────────────────────────────────
sgs="$(aws ec2 describe-security-groups --filters "$TAG_FILTER" --output json 2>/dev/null)"
sg_arr="$(jq -r '[.SecurityGroups[] | {
  name: .GroupName,
  id: .GroupId,
  vpcId: .VpcId,
  rules: (
    [.IpPermissions[] as $permission | $permission.IpRanges[]? | {
      direction: "inbound",
      protocol: $permission.IpProtocol,
      fromPort: ($permission.FromPort // -1),
      toPort: ($permission.ToPort // -1),
      source: .CidrIp,
      description: (.Description // "")
    }] + [.IpPermissions[] as $permission | $permission.UserIdGroupPairs[]? | {
      direction: "inbound",
      protocol: $permission.IpProtocol,
      fromPort: ($permission.FromPort // -1),
      toPort: ($permission.ToPort // -1),
      source: .GroupId,
      description: (.Description // "")
    }] + [.IpPermissionsEgress[] as $permission | $permission.IpRanges[]? | {
      direction: "outbound",
      protocol: $permission.IpProtocol,
      fromPort: ($permission.FromPort // -1),
      toPort: ($permission.ToPort // -1),
      source: .CidrIp,
      description: (.Description // "")
    }]
  )
}]' <<<"$sgs")"

# ── Instances ──────────────────────────────────────────────────────────────
insts="$(aws ec2 describe-instances --filters "$TAG_FILTER" --output json 2>/dev/null)"
inst_arr="$(jq -r '[.Reservations[].Instances[] | {
  name: (.Tags[]? | select(.Key=="Name") | .Value),
  id: .InstanceId,
  state: .State.Name,
  privateIp: .PrivateIpAddress,
  publicIp: (.PublicIpAddress // null),
  subnetId: .SubnetId,
  securityGroupIds: [.SecurityGroups[].GroupId],
  instanceType: .InstanceType
}]' <<<"$insts")"

# ── NAT Gateways and Elastic IPs ────────────────────────────────────────────
nats="$(aws ec2 describe-nat-gateways --filter "$TAG_FILTER" --output json 2>/dev/null)"
nat_arr="$(jq -r '[.NatGateways[] | {id: .NatGatewayId, state: .State, vpcId: .VpcId}]' <<<"$nats")"
addresses="$(aws ec2 describe-addresses --filters "$TAG_FILTER" --output json 2>/dev/null)"
eip_arr="$(jq -r '[.Addresses[] | {allocationId: .AllocationId, associationId: (.AssociationId // ""), publicIp: .PublicIp}]' <<<"$addresses")"

# ── Peering ────────────────────────────────────────────────────────────────
peering_obj="null"
if [[ -n "$peer_id" && "$peer_id" != "null" ]]; then
  peer_json="$(aws ec2 describe-vpc-peering-connections --vpc-peering-connection-ids "$peer_id" --output json 2>/dev/null || echo '{"VpcPeeringConnections":[]}')"
  peering_obj="$(jq -r '.VpcPeeringConnections[0] | {
    id: .VpcPeeringConnectionId,
    name: (.Tags[]? | select(.Key=="Name") | .Value),
    statusCode: .Status.Code,
    statusMessage: .Status.Message,
    requesterVpcId: .RequesterVpcInfo.VpcId,
    accepterVpcId: .AccepterVpcInfo.VpcId,
    requesterCidr: .RequesterVpcInfo.CidrBlock,
    accepterCidr: .AccepterVpcInfo.CidrBlock
  }' <<<"$peer_json")"
fi

# ── Assemble ───────────────────────────────────────────────────────────────
inventory="$(jq -n \
  --arg sv "1" \
  --arg ga "$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
  --arg reg "$region" \
  --arg ph "$phase" \
  --argjson vpcs "$vpc_arr" \
  --argjson subnets "$subnet_arr" \
  --argjson igws "$igw_arr" \
  --argjson rts "$rt_arr" \
  --argjson sgs "$sg_arr" \
  --argjson insts "$inst_arr" \
  --argjson nats "$nat_arr" \
  --argjson eips "$eip_arr" \
  --argjson peering "$peering_obj" \
  '{
    schemaVersion: ($sv | tonumber),
    generatedAt: $ga,
    region: $reg,
    phase: $ph,
    vpcs: $vpcs,
    subnets: $subnets,
    internetGateways: $igws,
    routeTables: $rts,
    securityGroups: $sgs,
    instances: $insts,
    natGateways: $nats,
    elasticIps: $eips,
    peering: $peering
  }')"

out_file="$EVIDENCE_DIR/inventory/inventory-$timestamp.json"
latest_file="$EVIDENCE_DIR/inventory/inventory-latest.json"

echo "$inventory" | jq '.' > "$out_file"
cp "$out_file" "$latest_file"

log_ok "Inventory written to $out_file"
log_ok "Copy (latest) written to $latest_file"
log_info "Phase: $phase | Region: $region"
