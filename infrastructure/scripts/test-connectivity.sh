#!/usr/bin/env bash
# test-connectivity.sh — baseline|forward|reverse|ssh-app-b|isolation|all
set -Eeuo pipefail
source "$(dirname "$0")/lib.sh"

LOG_DIR="$EVIDENCE_DIR/terminal-logs"
mkdir -p "$LOG_DIR"

SSH_OPTS="-o BatchMode=yes -o ConnectTimeout=10 -o StrictHostKeyChecking=accept-new"

# Write a log file: command, location, timestamp, raw output, RESULT line.
write_log() {
  local test_name="$1"
  local command="$2"
  local location="$3"
  local raw_output="$4"
  local result_line="$5"
  local ts
  ts="$(date -u +%Y%m%dT%H%M%SZ)"
  local logfile="$LOG_DIR/${test_name}-${ts}.log"

  {
    echo "# Command:   $command"
    echo "# Location:  $location"
    echo "# Timestamp: ${ts}Z"
    echo "#"
    echo "$raw_output"
    echo ""
    echo "RESULT: $test_name $result_line"
  } > "$logfile"

  echo "$logfile"
}

# ── Tests ──────────────────────────────────────────────────────────────────

test_baseline() {
  log_info "Baseline test: ping App-B from App-A (expected: 100% loss before peering)."
  local cmd="ssh $SSH_OPTS ewb-app-a 'ping -c 4 10.20.1.10'"
  local output
  output="$(ssh $SSH_OPTS ewb-app-a 'ping -c 4 10.20.1.10' 2>&1 || true)"

  local result_line
  if echo "$output" | grep -qE 'packets transmitted.*received.*100%.*packet loss'; then
    result_line="PASS: 100% packet loss as expected (no peering yet)."
    log_ok "$result_line"
  elif echo "$output" | grep -qiE 'permission denied|connection timed out|could not resolve|refused'; then
    result_line="FAIL: SSH or connection error — test did not run. Output: $(echo "$output" | tail -1)"
    log_error "$result_line"
  else
    result_line="FAIL: unexpected output — expected 100% loss. $(echo "$output" | tail -1)"
    log_error "$result_line"
  fi

  local logfile
  logfile="$(write_log "baseline" "$cmd" "ewb-app-a" "$output" "$result_line")"
  log_info "Log: $logfile"
}

test_forward() {
  log_info "Forward ping: App-A → App-B (expected: 0% loss)."
  local cmd="ssh $SSH_OPTS ewb-app-a 'ping -c 4 10.20.1.10'"
  local output
  output="$(ssh $SSH_OPTS ewb-app-a 'ping -c 4 10.20.1.10' 2>&1 || true)"

  local result_line
  if echo "$output" | grep -qE '4 received' && echo "$output" | grep -qE '0% packet loss'; then
    result_line="PASS: 4 received, 0% packet loss."
    log_ok "$result_line"
  else
    result_line="FAIL: did not get 4 replies with 0% loss. $(echo "$output" | tail -1)"
    log_error "$result_line"
  fi

  local logfile
  logfile="$(write_log "forward" "$cmd" "ewb-app-a" "$output" "$result_line")"
  log_info "Log: $logfile"
}

test_reverse() {
  log_info "Reverse ping: App-B → App-A (expected: 0% loss)."
  local cmd="ssh $SSH_OPTS ewb-app-b 'ping -c 4 10.10.2.10'"
  local output
  output="$(ssh $SSH_OPTS ewb-app-b 'ping -c 4 10.10.2.10' 2>&1 || true)"

  local result_line
  if echo "$output" | grep -qE '4 received' && echo "$output" | grep -qE '0% packet loss'; then
    result_line="PASS: 4 received, 0% packet loss."
    log_ok "$result_line"
  else
    result_line="FAIL: did not get 4 replies with 0% loss. $(echo "$output" | tail -1)"
    log_error "$result_line"
  fi

  local logfile
  logfile="$(write_log "reverse" "$cmd" "ewb-app-b" "$output" "$result_line")"
  log_info "Log: $logfile"
}

test_ssh_app_b() {
  log_info "SSH to App-B via bastion (ProxyJump)."
  local cmd="ssh $SSH_OPTS ewb-app-b 'hostname'"
  local output
  output="$(ssh $SSH_OPTS ewb-app-b 'hostname' 2>&1 || true)"

  local result_line
  local hostname
  hostname="$(echo "$output" | tail -1 | tr -d '[:space:]')"
  if [[ -n "$hostname" && "$output" != *"Permission denied"* && "$output" != *"timed out"* ]]; then
    result_line="PASS: remote hostname is $hostname."
    log_ok "$result_line"
  else
    result_line="FAIL: could not get remote hostname. $(echo "$output" | tail -1)"
    log_error "$result_line"
  fi

  local logfile
  logfile="$(write_log "ssh-app-b" "$cmd" "ewb-app-b" "$output" "$result_line")"
  log_info "Log: $logfile"
}

test_isolation() {
  log_info "Isolation check: App-A and App-B must have no public IP."
  local cmd="aws ec2 describe-instances --filters $TAG_FILTER --query '...[PublicIpAddress]'"
  local output
  output="$(aws ec2 describe-instances --filters "$TAG_FILTER" \
    --query 'Reservations[].Instances[?Tags[?Key==`Name` && Value==`ewb-app-a`] || Tags[?Key==`Name` && Value==`ewb-app-b`]].PublicIpAddress' \
    --output text 2>&1 || true)"

  local result_line
  # Empty output or "None" means no public IPs
  if [[ -z "$output" || "$output" == "None" || "$(echo "$output" | tr -d '[:space:]')" == "None" ]]; then
    result_line="PASS: no public IPs on App-A or App-B."
    log_ok "$result_line"
  else
    result_line="FAIL: found public IP(s): $output"
    log_error "$result_line"
  fi

  local logfile
  logfile="$(write_log "isolation" "$cmd" "AWS CLI" "$output" "$result_line")"
  log_info "Log: $logfile"
}

# ── Dispatch ───────────────────────────────────────────────────────────────
subcmd="${1:-}"

case "$subcmd" in
  baseline)   test_baseline ;;
  forward)    test_forward ;;
  reverse)    test_reverse ;;
  ssh-app-b)  test_ssh_app_b ;;
  isolation)  test_isolation ;;
  all)
    test_baseline
    test_forward
    test_reverse
    test_ssh_app_b
    test_isolation
    log_ok "All tests completed. Logs in $LOG_DIR."
    ;;
  *)
    echo "Usage: $0 {baseline|forward|reverse|ssh-app-b|isolation|all}"
    exit 1
    ;;
esac
