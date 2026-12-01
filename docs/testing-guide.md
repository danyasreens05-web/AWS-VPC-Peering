# Testing Guide

## Six connectivity tests

### T1: Baseline (no peering)
- **Location**: ewb-app-a (via bastion ProxyJump)
- **Command**: `ssh ewb-app-a` then `ping -c 4 10.20.1.10`
- **Expected**: 100% packet loss — no route to VPC B yet.
- **Pass criteria**: The ping runs and reports 100% loss. A timeout or SSH error is NOT a pass.

### T2: Forward Ping (App-A → App-B)
- **Location**: ewb-app-a (via bastion ProxyJump)
- **Command**: `ssh ewb-app-a` then `ping -c 4 10.20.1.10`
- **Expected**: 4 packets transmitted, 4 received, 0% packet loss.
- **Pass criteria**: 4 received and 0% loss in the parsed output.

### T3: Reverse Ping (App-B → App-A)
- **Location**: ewb-app-b (via bastion ProxyJump)
- **Command**: `ssh ewb-app-b` then `ping -c 4 10.10.2.10`
- **Expected**: 4 packets transmitted, 4 received, 0% packet loss.

### T4: Private SSH via Bastion
- **Location**: ewb-app-b (via bastion ProxyJump)
- **Command**: `ssh ewb-app-b` then `hostname`
- **Expected**: SSH session opens and `hostname` returns the App-B hostname.
- **Pass criteria**: Output contains a shell prompt or hostname, no "Permission denied" or "timed out".

### T5: Isolation Check
- **Location**: Student laptop (AWS CLI)
- **Command**: `aws ec2 describe-instances --filters "Name=tag:Project,Values=EWB-VPC-Peering" --query 'Reservations[].Instances[?PublicIpAddress!=null].[Tags[?Key==`Name`].Value|[0],PublicIpAddress]' --output text`
- **Expected**: Empty output or "None" — no public IPs on App-A or App-B.

### T6: Controlled Failure
- **Location**: Student laptop (terminal)
- **Command**: `./controlled-failure.sh remove` → forward ping fails → `./controlled-failure.sh restore` → forward ping passes.
- **Expected**: Remove → 100% loss. Restore → 4 received, 0% loss.

## Automated vs manual pass

- **Automated (green badge)**: the dashboard parsed the output and detected the pass condition automatically.
- **Manual (blue badge)**: you clicked "Mark passed (manual)" because the output didn't match the parser but you confirmed it visually.

## Evidence

For each test:
1. Paste the actual terminal output.
2. Click "Parse output" for automatic pass/fail.
3. Attach screenshots as visual evidence.
4. The dashboard stores everything in localStorage and includes it in the PDF report.

## Running tests via script

```bash
./test-connectivity.sh baseline     # T1
./test-connectivity.sh forward      # T2
./test-connectivity.sh reverse      # T3
./test-connectivity.sh ssh-app-b    # T4
./test-connectivity.sh isolation    # T5
./test-connectivity.sh all          # all five
```

Logs are written to `evidence/terminal-logs/`.
