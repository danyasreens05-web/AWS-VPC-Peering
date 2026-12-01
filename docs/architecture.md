# Architecture

## Overview

This project creates two VPCs in the same AWS account and region (`ap-south-1`), connects them with a VPC peering connection, and proves private connectivity through ICMP ping and SSH tests.

## Components

### VPC A (10.10.0.0/16)
- **ewb-a-public** (10.10.1.0/24) — hosts the bastion. Has an Internet Gateway route (0.0.0.0/0 → IGW).
- **ewb-a-private** (10.10.2.0/24) — hosts App-A. No internet access. Peer route to VPC B.
- **ewb-igw-a** — the only Internet Gateway in the project, attached to VPC A.

### VPC B (10.20.0.0/16)
- **ewb-b-private** (10.20.1.0/24) — hosts App-B. No IGW, no internet access. Peer route to VPC A.

### Route Tables
| Route table | Subnet | Routes |
|---|---|---|
| ewb-rt-a-public | ewb-a-public | local, 0.0.0.0/0 → IGW, 10.20.0.0/16 → pcx |
| ewb-rt-a-private | ewb-a-private | local, 10.20.0.0/16 → pcx |
| ewb-rt-b-private | ewb-b-private | local, 10.10.0.0/16 → pcx |

### Security Groups
| SG | Inbound rules |
|---|---|
| ewb-sg-bastion | TCP 22 from student public IP /32 |
| ewb-sg-app-a | TCP 22 from 10.10.1.10/32, ICMP 8 from 10.20.1.10/32 |
| ewb-sg-app-b | TCP 22 from 10.10.1.10/32, ICMP 8 from 10.10.2.10/32 |

All three SGs have allow-all egress (0.0.0.0/0, all protocols).

### Instances
| Instance | VPC | Subnet | Private IP | Public IP |
|---|---|---|---|---|
| ewb-bastion | A | public | 10.10.1.10 | yes |
| ewb-app-a | A | private | 10.10.2.10 | no |
| ewb-app-b | B | private | 10.20.1.10 | no |

### VPC Peering
- **Name**: ewb-a-b-peer
- **Requester**: VPC A (10.10.0.0/16)
- **Accepter**: VPC B (10.20.0.0/16)
- **Auto-accept**: yes (same account)
- **Status**: active

## Why the public route table has a peering route

The bastion uses SSH ProxyJump to reach App-B. When the bastion opens a TCP connection to 10.20.1.10, the packet leaves the bastion's subnet through the **public** route table, which must have a route to 10.20.0.0/16 via the peering connection. Without this route, the SSH connection to App-B would fail.
