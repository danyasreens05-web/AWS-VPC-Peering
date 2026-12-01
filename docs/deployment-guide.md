# Deployment Guide

## Phase 0: Prerequisites

1. Install the AWS CLI, Terraform (>= 1.5), and ensure `ssh` is available.
2. Run `aws configure` and set the region to `ap-south-1`.
3. Create an EC2 key pair named `ewb-lab` in `ap-south-1` and save the `.pem` to `~/.ssh/ewb-lab.pem`.
4. Copy `infrastructure/terraform/terraform.tfvars.example` to `terraform.tfvars`.
5. Set `student_name` to your name and `my_public_ip_cidr` to your public IP as a /32 (e.g. `203.0.113.5/32`).
6. Run `./check-prerequisites.sh` — it verifies everything above.

## Phase 1: Base infrastructure

1. Run `./deploy-base.sh`.
   - This runs `terraform init`, `fmt -check`, `validate`, `plan` (with `enable_peering=false`), then asks you to type `apply`.
   - Creates: 2 VPCs, 3 subnets, 1 IGW, 3 route tables, 3 security groups, 3 EC2 instances.
2. Copy the SSH config snippet from `terraform output ssh_config_snippet` into `~/.ssh/config`.
3. Run `./test-connectivity.sh baseline` — ping App-B from App-A. Expect 100% packet loss (no peering yet).

## Phase 2: Enable peering

1. Run `./enable-peering.sh`.
   - Plans with `enable_peering=true`, verifies no instances are replaced/deleted, then asks you to type `enable-peering`.
   - Creates the VPC peering connection and 3 peering routes.
   - Verifies peering status is `active` and all 3 route tables have an active peer route.
2. Run `./validate-network.sh` — checks instances, IPs, SGs, route tables, IGW, and no NAT.
3. Run `./test-connectivity.sh all` — baseline (skip if already done), forward, reverse, SSH, isolation.
4. Run `./collect-inventory.sh` — writes `evidence/inventory/inventory-<timestamp>.json` and `inventory-latest.json`.
5. Import the inventory JSON into the dashboard to see live AWS state.

## Phase 3: Controlled failure (optional but recommended)

1. Run `./controlled-failure.sh remove` — removes the App-B ICMP rule only (never touches SSH).
2. Run `./test-connectivity.sh forward` — expect 100% loss.
3. Run `./controlled-failure.sh restore` — restores the ICMP rule.
4. Run `./test-connectivity.sh forward` — expect 4 received, 0% loss.

## Phase 4: Report and cleanup

1. In the dashboard, fill in the Documentation form and export a PDF report.
2. Run `./cleanup.sh` — type `destroy` to destroy all Terraform resources.
3. Verify no leftover resources in the script output.
4. Check the AWS Billing console to confirm charges stop.
