# EWB-VPC-Peering Automation Scripts

| Script | Purpose |
|---|---|
| `check-prerequisites.sh` | Verify terraform, aws, jq, ssh; AWS auth; key pair; tfvars. |
| `deploy-base.sh` | init, fmt-check, validate, plan (no peering), confirm, apply. |
| `enable-peering.sh` | Enable peering; abort if instances are replaced; verify routes. |
| `validate-network.sh` | Tag-filtered AWS CLI checks for instances, SGs, routes, IGW, NAT. |
| `collect-inventory.sh` | Write evidence/inventory/inventory-*.json in the app schema. |
| `test-connectivity.sh` | baseline, forward, reverse, ssh-app-b, isolation, all. |
| `controlled-failure.sh` | remove, restore, status for the App-B ICMP rule via Terraform. |
| `cleanup.sh` | Show state, confirm, terraform destroy, list leftovers. |

All scripts source `lib.sh` for shared helpers. Run them from any directory.
