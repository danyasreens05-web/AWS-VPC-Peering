# Security Analysis

## Attack surface

| Resource | Exposed to internet | Ports |
|---|---|---|
| ewb-bastion | Yes (public IP) | TCP 22 from student IP /32 only |
| ewb-app-a | No | TCP 22 from bastion /32, ICMP 8 from App-B /32 |
| ewb-app-b | No | TCP 22 from bastion /32, ICMP 8 from App-A /32 |

## Security principles applied

1. **Least privilege SSH** — the bastion accepts SSH only from the student's public IP as a /32. App instances accept SSH only from the bastion's private IP. No 0.0.0.0/0 ingress rules anywhere.

2. **No public IPs on private instances** — `associate_public_ip_address = false` on App-A and App-B. `map_public_ip_on_launch = false` on all subnets.

3. **No IGW on VPC B** — VPC B has no path to the internet. Even if an instance in VPC B were compromised, it could not reach the internet.

4. **IMDSv2 required** — all three instances enforce `http_tokens = "required"`, blocking SSRF attacks that read instance metadata via IMDSv1.

5. **Encrypted EBS** — all root volumes are `gp3` with `encrypted = true`.

6. **Controlled failure isolation** — `controlled-failure.sh` targets only the ICMP rule via `-target`, and the script verifies the plan changes exactly 1 resource and never touches the SSH rule.

## What is NOT hardened (educational scope)

- **Egress is allow-all** on all three SGs. In production, egress should be restricted to known destinations. For this lab, allow-all egress is acceptable because the instances need no outbound internet access (no IGW on private subnets) and the bastion needs egress for SSH proxying.
- **No VPC flow logs** — would add cost. Enable in production.
- **No GuardDuty / Inspector** — out of scope for this lab.

## Validation

Run `./validate-network.sh` to verify:
- App-A and App-B have no public IPs
- Bastion has a public IP
- Bastion SSH source is a /32 (not 0.0.0.0/0)
- App SSH sources are 10.10.1.10/32
- ICMP sources are the correct /32 from the other app
- No IGW on VPC B
- No NAT gateways
- Peering is active (if enabled)
