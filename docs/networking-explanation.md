# Networking Explanation

## Why two VPCs?

VPCs are isolated by default. Traffic between VPCs does not flow unless you explicitly connect them. This project uses a **VPC peering connection** — the simplest way to route traffic between two VPCs in the same AWS account and region.

## Why no NAT gateway?

NAT gateways cost money (~$32/month minimum) and are unnecessary for this lab. App-A and App-B don't need outbound internet access — they only need to talk to each other. The bastion provides the only internet-facing entry point.

## Why does VPC B have no IGW?

VPC B hosts only private instances. Adding an IGW to VPC B would be pointless without a route table entry to it, and no subnet in VPC B needs internet access. Keeping VPC B IGW-free is a security principle: reduce the attack surface.

## Route tables explained

Each subnet must be associated with exactly one route table. AWS adds a `local` route automatically (the VPC's own CIDR) — this cannot be deleted or modified.

- **ewb-rt-a-public**: has `0.0.0.0/0 → IGW` (internet access) and `10.20.0.0/16 → pcx` (peering route to VPC B). The peering route is needed because the bastion SSH-proxies to App-B.
- **ewb-rt-a-private**: has only `10.20.0.0/16 → pcx`. App-A reaches App-B through this route.
- **ewb-rt-b-private**: has only `10.10.0.0/16 → pcx`. This is the **return route** — without it, ICMP replies from App-B would never reach App-A.

## Why both forward and reverse ping?

Forward ping (App-A → App-B) proves the App-B ICMP ingress rule works and the forward route exists. Reverse ping (App-B → App-A) proves the App-A ICMP ingress rule works and the return route exists. Both directions must pass for the peering to be fully functional.

## SSH ProxyJump

The bastion is the only host with a public IP. To SSH to App-A or App-B, you SSH through the bastion using `ProxyJump`. Your laptop connects to the bastion's public IP, and the bastion opens a second TCP connection to the private instance's private IP. This is why the bastion's SG allows SSH from your IP, and the app SGs allow SSH from the bastion's private IP (10.10.1.10/32).

## Why ICMP type 8 code 0?

ICMP type 8 is Echo Request (what `ping` sends). Code 0 is the standard code for Echo Request. The security group rule allows port 8 (from_port=8, to_port=0 in the Terraform `aws_vpc_security_group_ingress_rule` resource, which maps to type 8 / code 0).
