import type { Inventory, ValidationCheck, DeployStatus } from '@/types/inventory';

export function deriveDeployStatus(inv: Inventory | null): DeployStatus {
  if (!inv) return 'UNKNOWN';
  if (inv.peering?.statusCode === 'active') return 'ACTIVE';
  if (inv.peering?.statusCode === 'pending-acceptance' || inv.peering?.statusCode === 'provisioning') return 'DEPLOYING';
  if (inv.peering?.statusCode === 'failed' || inv.peering?.statusCode === 'rejected') return 'FAILED';
  if (inv.peering?.statusCode === 'deleted') return 'DESTROYED';
  const hasRunning = inv.instances.some((i) => i.state === 'running');
  if (hasRunning) return 'DEPLOYING';
  return 'UNKNOWN';
}

export function derivePhase(inv: Inventory | null): 'base' | 'peering' | 'unknown' {
  if (!inv) return 'unknown';
  if (inv.peering?.statusCode === 'active') return 'peering';
  return 'base';
}

function findInstance(inv: Inventory, name: string): Inventory['instances'][number] | undefined {
  return inv.instances.find((i) => i.name === name);
}

function findSG(inv: Inventory, name: string): Inventory['securityGroups'][number] | undefined {
  return inv.securityGroups.find((s) => s.name === name);
}

function cidrsOverlap(a: string, b: string): boolean {
  const [aNet, aMask] = a.split('/').map(Number);
  const [bNet, bMask] = b.split('/').map(Number);
  if (isNaN(aNet) || isNaN(bNet)) return false;
  const aIp = ipToInt(a);
  const bIp = ipToInt(b);
  const mask = Math.min(aMask, bMask);
  const maskBits = (0xffffffff << (32 - mask)) >>> 0;
  return (aIp & maskBits) === (bIp & maskBits);
}

function ipToInt(cidr: string): number {
  const parts = cidr.split('/');
  const ip = parts[0];
  const octets = ip.split('.').map(Number);
  return ((octets[0] << 24) + (octets[1] << 16) + (octets[2] << 8) + octets[3]) >>> 0;
}

function ipInCidr(ip: string, cidr: string): boolean {
  const [network, maskText] = cidr.split('/');
  const mask = Number(maskText);
  if (!Number.isInteger(mask) || mask < 0 || mask > 32 || !/^(\d{1,3}\.){3}\d{1,3}$/.test(ip)) return false;
  const maskBits = mask === 0 ? 0 : (0xffffffff << (32 - mask)) >>> 0;
  return (ipToInt(ip) & maskBits) === (ipToInt(network) & maskBits);
}

function isValidIpv4(ip: string): boolean {
  const octets = ip.split('.');
  return octets.length === 4 && octets.every((octet) => /^\d{1,3}$/.test(octet) && Number(octet) >= 0 && Number(octet) <= 255);
}

function isValidCidr(cidr: string): boolean {
  const [ip, maskText] = cidr.split('/');
  const mask = Number(maskText);
  return isValidIpv4(ip) && Number.isInteger(mask) && mask >= 0 && mask <= 32;
}

export function validateInventory(inv: Inventory | null, adminCidr = ''): ValidationCheck[] {
  const definitions = [
    ['bastion-ssh-admin-cidr', 'Bastion SSH restricted to admin CIDR', 'Security'],
    ['bastion-public-subnet', 'Bastion has public IP in a-public', 'Network'],
    ['app-a-no-public-ip', 'App-A has no public IP', 'Security'],
    ['app-b-no-public-ip', 'App-B has no public IP', 'Security'],
    ['app-a-ssh-source', 'App-A SSH only from bastion', 'Security'],
    ['app-b-ingress-sources', 'App-B SSH and ICMP only from VPC A', 'Security'],
    ['cidrs-no-overlap', 'VPC CIDRs do not overlap', 'Network'],
    ['igw-attached-only-a', 'ewb-igw-a attached only to VPC A', 'Network'],
    ['vpc-b-no-igw', 'VPC B has no Internet Gateway', 'Network'],
    ['vpc-b-no-nat', 'VPC B has no NAT Gateway', 'Network'],
    ['peering-active', 'Peering connection is active', 'Peering'],
    ['private-peer-routes', 'Both private route tables have peer routes', 'Peering'],
  ] as const;
  const checks = definitions.map(([id, name, category]) => ({
    id, name, category, result: 'unknown' as const, explanation: 'No inventory imported; evidence is unknown.',
  }));
  if (!inv) return checks;
  const set = (id: string, result: ValidationCheck['result'], explanation: string) => {
    const check = checks.find((item) => item.id === id);
    if (check) Object.assign(check, { result, explanation });
  };
  const sshRule = (sg: Inventory['securityGroups'][number] | undefined) => sg?.rules.filter((rule) => rule.direction === 'inbound' && rule.protocol === 'tcp' && rule.fromPort <= 22 && rule.toPort >= 22) ?? [];
  const bastionSg = findSG(inv, 'ewb-sg-bastion');
  const bastionSsh = sshRule(bastionSg);
  if (bastionSg) {
    const source = bastionSsh[0]?.source ?? '';
    const [adminIp, adminMask] = source.split('/');
    const isValidAdmin = adminMask === '32' && isValidIpv4(adminIp);
    set('bastion-ssh-admin-cidr', bastionSsh.length === 1 && source !== '0.0.0.0/0' && source !== '::/0' && (!adminCidr || source === adminCidr) && isValidAdmin ? 'pass' : 'fail',
      bastionSsh.length ? `SSH source: ${source || 'unknown'}${adminCidr ? ` (configured admin CIDR: ${adminCidr})` : ''}.` : 'No inbound SSH rule found.');
  }
  const bastion = findInstance(inv, 'ewb-bastion');
  const publicSubnet = inv.subnets.find((subnet) => subnet.name === 'ewb-a-public');
  if (bastion && publicSubnet) {
    if (bastion.publicIp === undefined || !bastion.subnetId) {
      set('bastion-public-subnet', 'unknown', 'Public IP or subnet association was not supplied.');
    } else {
      set('bastion-public-subnet', bastion.publicIp && bastion.subnetId === publicSubnet.id ? 'pass' : 'fail', `Bastion public IP ${bastion.publicIp || 'missing'}; subnet ${bastion.subnetId || 'unknown'}.`);
    }
  }
  for (const [name, id] of [['ewb-app-a', 'app-a-no-public-ip'], ['ewb-app-b', 'app-b-no-public-ip']]) {
    const instance = findInstance(inv, name);
    if (instance?.publicIp !== undefined) set(id, instance.publicIp ? 'fail' : 'pass', instance.publicIp ? `${name} has public IP ${instance.publicIp}.` : `${name} has no public IP.`);
  }
  const appASg = findSG(inv, 'ewb-sg-app-a');
  const appBSg = findSG(inv, 'ewb-sg-app-b');
  const bastionId = bastionSg?.id;
  if (appASg && inv.source !== 'terraform-output') {
    const rules = sshRule(appASg);
    const valid = rules.length > 0 && rules.every((rule) => rule.source === '10.10.1.0/24' || rule.source === '10.10.1.10/32' || rule.source === bastionId);
    set('app-a-ssh-source', valid ? 'pass' : 'fail', valid ? 'App-A SSH is limited to the bastion subnet, host, or security group.' : `App-A SSH sources: ${rules.map((rule) => rule.source).join(', ') || 'none'}.`);
  }
  if (appBSg && inv.source !== 'terraform-output') {
    const ingress = appBSg.rules.filter((rule) => rule.direction === 'inbound');
    const relevant = ingress;
    const sourceAllowed = (source: string) => source === '10.10.0.0/16' || source === appASg?.id || (source.includes('/') && ipInCidr(source.split('/')[0], '10.10.0.0/16'));
    const hasSsh = relevant.some((rule) => rule.protocol === 'tcp' && rule.fromPort <= 22 && rule.toPort >= 22);
    const hasIcmp = relevant.some((rule) => rule.protocol === 'icmp' || rule.protocol === '-1');
    const validSources = relevant.every((rule) => sourceAllowed(rule.source));
    set('app-b-ingress-sources', hasSsh && hasIcmp && validSources ? 'pass' : 'fail', `SSH ${hasSsh ? 'present' : 'missing'}, ICMP ${hasIcmp ? 'present' : 'missing'}; sources ${relevant.map((rule) => rule.source).join(', ') || 'none'}.`);
  }
  const a = inv.vpcs.find((vpc) => vpc.name === 'ewb-vpc-a');
  const b = inv.vpcs.find((vpc) => vpc.name === 'ewb-vpc-b');
  if (a && b) {
    if (!isValidCidr(a.cidr) || !isValidCidr(b.cidr)) {
      set('cidrs-no-overlap', 'unknown', 'One or both VPC CIDRs were not supplied or are invalid.');
    } else {
      set('cidrs-no-overlap', cidrsOverlap(a.cidr, b.cidr) ? 'fail' : 'pass', `${a.cidr} and ${b.cidr} ${cidrsOverlap(a.cidr, b.cidr) ? 'overlap' : 'do not overlap'}.`);
    }
  }
  const igwsForB = inv.internetGateways.filter((igw) => igw.attachedVpcId === b?.id);
  const igwA = inv.internetGateways.find((igw) => igw.name === 'ewb-igw-a');
  if (inv.source !== 'terraform-output' && (inv.internetGateways.length || inv.vpcs.length)) set('igw-attached-only-a', igwA && igwA.attachedVpcId === a?.id && !inv.internetGateways.some((igw) => igw.attachedVpcId && igw.attachedVpcId !== a?.id) ? 'pass' : 'fail', igwA ? `${igwA.name} attached to ${igwA.attachedVpcId}.` : 'Expected ewb-igw-a was not found or is detached.');
  if (inv.source !== 'terraform-output' && b && (inv.internetGateways.length || inv.vpcs.length)) set('vpc-b-no-igw', igwsForB.length === 0 ? 'pass' : 'fail', `${igwsForB.length} Internet Gateway(s) attached to VPC B.`);
  if (inv.natGateways) set('vpc-b-no-nat', inv.natGateways.some((nat) => !nat.vpcId || nat.vpcId === b?.id) ? 'fail' : 'pass', `${inv.natGateways.length} NAT Gateway(s) retrieved; VPC B must have none.`);
  if (inv.peering && inv.peering.statusCode !== 'unknown') set('peering-active', inv.peering.statusCode === 'active' ? 'pass' : 'fail', `Peering status: ${inv.peering.statusCode}.`);
  if (inv.peering && inv.source !== 'terraform-output') {
    const required = [['ewb-rt-a-private', '10.20.0.0/16'], ['ewb-rt-b-private', '10.10.0.0/16']];
    const missing = required.filter(([name, cidr]) => !inv.routeTables.find((table) => table.name === name)?.routes.some((route) => route.destination === cidr && route.target === inv.peering?.id && route.state === 'active'));
    if (inv.routeTables.length) set('private-peer-routes', missing.length === 0 ? 'pass' : 'fail', missing.length ? `Missing valid peer route: ${missing.map(([name, cidr]) => `${name} ${cidr} → ${inv.peering?.id}`).join('; ')}.` : 'Both private route tables have active peer routes.');
  }
  return checks;
}

export function getSecuritySummary(checks: ValidationCheck[]): { pass: number; fail: number; unknown: number } {
  return {
    pass: checks.filter((c) => c.result === 'pass').length,
    fail: checks.filter((c) => c.result === 'fail').length,
    unknown: checks.filter((c) => c.result === 'unknown').length,
  };
}

export function getConnectivityStatus(tests: TestRecordLite[]): { connected: boolean; label: string; explanation: string } {
  const t2 = tests.find((t) => t.id === 't2');
  const t3 = tests.find((t) => t.id === 't3');
  if (!t2 || !t3) return { connected: false, label: 'Unknown', explanation: 'Connectivity tests not configured.' };
  if (t2.status === 'not-run' && t3.status === 'not-run') return { connected: false, label: 'Unknown', explanation: 'No connectivity tests have been run yet.' };
  const passed = [t2, t3].filter((t) => t.status === 'passed-manual' || t.status === 'passed-automated');
  if (passed.length === 2) return { connected: true, label: 'Connected', explanation: 'Both forward and reverse ping tests passed.' };
  if (passed.length === 1) return { connected: false, label: 'Partial', explanation: 'Only one of two ping tests passed.' };
  return { connected: false, label: 'Not connected', explanation: 'Connectivity tests have not passed.' };
}

interface TestRecordLite {
  id: string;
  status: string;
}

// Parse ping output
export function parsePingOutput(output: string): { transmitted: number; received: number; loss: number } | null {
  const match = output.match(/(\d+)\s+packets transmitted,\s*(\d+)\s+(?:packets\s+)?received.*?(\d+(?:\.\d+)?)%\s+packet loss/i);
  if (!match) return null;
  return {
    transmitted: Number.parseInt(match[1], 10),
    received: Number.parseInt(match[2], 10),
    loss: Number.parseFloat(match[3]),
  };
}

export function parseConnectivityLog(log: string): { testId: string; result: 'pass' | 'fail'; message: string }[] {
  const results: { testId: string; result: 'pass' | 'fail'; message: string }[] = [];
  const lines = log.split('\n');
  for (const line of lines) {
    const m = line.match(/RESULT:\s*(\S+)\s+(PASS|FAIL)\s*:?\s*(.*)/i);
    if (m) {
      results.push({ testId: m[1].toLowerCase(), result: m[2].toLowerCase() as 'pass' | 'fail', message: m[3] });
    }
  }
  return results;
}

// Security check for private keys / AWS credentials
const PRIVATE_KEY_PATTERNS = [
  /BEGIN RSA PRIVATE KEY/,
  /BEGIN OPENSSH PRIVATE KEY/,
  /BEGIN PRIVATE KEY/,
  /AKIA[0-9A-Z]{16}/,
  /aws_secret_access_key/i,
];

export function containsSecrets(text: string): boolean {
  return PRIVATE_KEY_PATTERNS.some((p) => p.test(text));
}
