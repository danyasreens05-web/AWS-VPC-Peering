# Troubleshooting

## "ssh: connect to host 10.20.1.10 port 22: Connection timed out"

The bastion cannot reach App-B. Check:
1. Is peering enabled? Run `terraform output peering_id` — should not be null.
2. Does ewb-rt-a-public have a route to 10.20.0.0/16 via the peering connection? The bastion's subnet uses the public route table, and ProxyJump traffic leaves through it.
3. Does ewb-sg-app-b allow TCP 22 from 10.10.1.10/32?
4. Is App-B running? Check `aws ec2 describe-instances`.

## "ping: 100% packet loss" after peering is enabled

1. Check the route tables have peering routes: `aws ec2 describe-route-tables --filters "Name=tag:Project,Values=EWB-VPC-Peering"`.
2. Check the ICMP security group rule exists on App-B: `./controlled-failure.sh status`.
3. Check peering status is `active`: `aws ec2 describe-vpc-peering-connections --vpc-peering-connection-ids <pcx-id>`.
4. If routes are in `blackhole` state, the peering connection may have been deleted or rejected.

## "Permission denied (publickey)"

1. Verify the key pair name matches: `terraform output ssh_config_snippet`.
2. Verify the key file permissions: `chmod 400 ~/.ssh/ewb-lab.pem`.
3. Verify the key pair in AWS matches your local `.pem` file.
4. Verify you are using `ec2-user` (Amazon Linux 2023).

## "terraform validate" fails

1. Run `terraform fmt` to fix formatting.
2. Ensure `student_name` and `my_public_ip_cidr` are set in `terraform.tfvars`.
3. Ensure `my_public_ip_cidr` is a valid /32 (e.g. `203.0.113.5/32`).

## enable-peering.sh aborts with "would delete or replace instances"

This happens if the Terraform plan detects that enabling peering would recreate instances. Common causes:
- The AMI SSM parameter resolved to a new AMI since the base deployment.
- A variable changed that affects instance configuration.

Fix: do not change any variables between phase 1 and phase 2. Only `enable_peering` should change.

## collect-inventory.sh produces empty arrays

1. Verify instances are running: `aws ec2 describe-instances --filters "Name=tag:Project,Values=EWB-VPC-Peering"`.
2. Verify the tag is `Project=EWB-VPC-Peering` (case-sensitive).
3. Verify you are in the correct region: `aws configure get region`.

## Dashboard import fails with "schemaVersion must be 1"

The JSON file does not match the expected schema. Ensure you are importing a file produced by `collect-inventory.sh`, or the sample file at `src/dev/sample-inventory.example.json`.
