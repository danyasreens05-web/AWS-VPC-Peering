# Cleanup Guide

## When to clean up

Run cleanup as soon as you finish testing. EC2 instances, EBS volumes, and public IPv4 addresses incur charges as long as they exist — even when instances are stopped.

## Steps

1. **Save your evidence first**: terminal logs, inventory JSON, screenshots, and the exported PDF report. Destroyed resources cannot be recovered.
2. Run `./cleanup.sh` from the `infrastructure/scripts/` directory.
3. The script shows all tagged resources and asks you to type `destroy` to confirm.
4. It runs `terraform destroy` — this destroys everything in the Terraform state.
5. After destroy, it checks for leftover EC2 instances, VPCs, unattached EBS volumes, and unassociated Elastic IPs.
6. Check the AWS Billing console to confirm charges stop.

## What gets destroyed

- 3 EC2 instances (bastion, app-a, app-b)
- 3 EBS volumes (root volumes, delete_on_termination=true)
- 1 public IPv4 address (auto-assigned to the bastion, released on termination)
- 2 VPCs
- 3 subnets
- 1 Internet Gateway
- 3 route tables
- 3 security groups
- 1 VPC peering connection (if enabled)

## What is NOT destroyed

- The EC2 key pair `ewb-lab` — the script suggests `aws ec2 delete-key-pair --key-name ewb-lab` but does not run it, in case other projects use the same key.
- Any resources created outside Terraform (manual AWS console changes).
- EBS snapshots, if any were created manually.

## Dashboard cleanup page

The dashboard's Cleanup Center has a typed `DESTROY` gate. You must type DESTROY (all caps) before the cleanup command is revealed. The app itself destroys nothing — it shows you the commands to run in your terminal.

## After cleanup

- Paste the `terraform destroy` output into the dashboard as evidence.
- Save the evidence to the report.
- Verify in the AWS console that no tagged resources remain.
