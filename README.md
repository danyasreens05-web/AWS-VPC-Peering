# EWB-VPC-Peering — AWS VPC Peering Lab

An educational project that connects two AWS VPCs via VPC peering and proves private connectivity through a bastion host. This repo contains three components:

1. **Dashboard app** (`src/`) — React + TypeScript + Vite dashboard for tracking the deployment, recording test evidence, and exporting a PDF report.
2. **Terraform infrastructure** (`infrastructure/terraform/`) — 13 `.tf` files defining two VPCs, three subnets, one IGW, three route tables, three security groups, three EC2 instances, and a VPC peering connection.
3. **Automation scripts** (`infrastructure/scripts/`) — 9 bash scripts covering prerequisites, two-phase deployment, network validation, connectivity testing, controlled failure, inventory collection, and cleanup.

## Architecture

```
┌─────────────────── VPC A (10.10.0.0/16) ───────────────────┐
│                                                              │
│  ewb-a-public (10.10.1.0/24)    ewb-a-private (10.10.2.0/24)│
│  ┌────────────────────┐         ┌────────────────────┐      │
│  │ ewb-bastion        │         │ ewb-app-a          │      │
│  │ 10.10.1.10         │         │ 10.10.2.10         │      │
│  │ Public IP: yes     │         │ Public IP: no      │      │
│  │ SG: ewb-sg-bastion │         │ SG: ewb-sg-app-a   │      │
│  └─────────┬──────────┘         └─────────┬──────────┘      │
│            │ SSH 22                        │ ICMP 8         │
│  ┌─────────┴──────────┐         ┌─────────┴──────────┐      │
│  │ ewb-igw-a (IGW)    │         │ ewb-rt-a-private   │      │
│  │ → 0.0.0.0/0        │         │ → 10.20.0.0/16 pcx │      │
│  └────────────────────┘         └────────────────────┘      │
└──────────────────────────┬───────────────────────────────────┘
                           │ VPC Peering (pcx)
                           │ ewb-a-b-peer
┌──────────────────────────┴───────────────────────────────────┐
│                     VPC B (10.20.0.0/16)                     │
│  ewb-b-private (10.20.1.0/24)                                │
│  ┌────────────────────┐         ┌────────────────────┐      │
│  │ ewb-app-b          │         │ ewb-rt-b-private   │      │
│  │ 10.20.1.10         │         │ → 10.10.0.0/16 pcx │      │
│  │ Public IP: no      │         └────────────────────┘      │
│  │ SG: ewb-sg-app-b   │                                       │
│  └────────────────────┘                                       │
│  No IGW — VPC B has no internet access                       │
└──────────────────────────────────────────────────────────────┘
```

See `diagrams/architecture.mmd` for the Mermaid source and `diagrams/architecture.svg` for a rendered diagram.

## Quick start

### Prerequisites
- AWS CLI configured with a valid profile and region set to `ap-south-1`
- Terraform >= 1.5
- An EC2 key pair named `ewb-lab` in `ap-south-1`
- SSH key at `~/.ssh/ewb-lab.pem`

### Deploy
```bash
cd infrastructure/scripts
./check-prerequisites.sh          # verify tooling and credentials
cp ../terraform/terraform.tfvars.example ../terraform/terraform.tfvars
# Edit terraform.tfvars: set student_name and my_public_ip_cidr
./deploy-base.sh                  # phase 1: VPCs, subnets, IGW, instances
./test-connectivity.sh baseline   # confirm no connectivity before peering
./enable-peering.sh               # phase 2: peering connection + routes
./validate-network.sh             # verify routes and SGs
./test-connectivity.sh all        # forward, reverse, SSH, isolation
./collect-inventory.sh            # export inventory JSON for the dashboard
```

### Dashboard
The dashboard runs on Vite. Open it to:
- View the architecture, route tables, and security groups
- Import the inventory JSON from `collect-inventory.sh`
- Record test results with screenshots
- Export a PDF report for submission

### Cleanup
```bash
./cleanup.sh                      # terraform destroy + leftover check
```

## Project structure
```
src/                          React dashboard
  components/                 UI components (Card, Button, Badge, etc.)
  config/plan.ts              Static project configuration
  pages/                      11 pages (Overview, Architecture, Inventory, etc.)
  types/inventory.ts          Inventory JSON schema (schemaVersion: 1)
  dev/sample-inventory.example.json   Sample data (fake IDs, never loaded by default)
infrastructure/
  terraform/                  13 .tf files
  scripts/                    9 bash scripts + lib.sh
docs/                         Architecture, deployment, networking, security docs
diagrams/                     Mermaid + SVG architecture diagram
evidence/                     Terminal logs, inventory, screenshots (gitignored)
reports/                      Exported PDF reports
```

## License
MIT — see [LICENSE](LICENSE).
