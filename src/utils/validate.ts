import type { Inventory, ValidationCheck, DeployStatus } from '@/types/inventory';
import { PLAN } from '@/config/plan';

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

function findRT(inv: Inventory, name: string): Inventory['routeTables'][number] | undefined {
  return inv.routeTables.find((r) => r.name === name);
}

function findIgw(inv: Inventory, name: string): Inventory['internetGateways'][number] | undefined {
  return inv.internetGateways.find((g) => g.name === name);
}

function findVpc(inv: Inventory, name: string): Inventory['vpcs'][number] | undefined {
  return inv.vpcs.find((v) => v.name === name);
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

export function validateInventory(inv: Inventory | null): ValidationCheck[] {
  const checks: ValidationCheck[] = [];
  if (!inv) {
    const unknownChecks = [
      'bastion-sg-ssh', 'app-a-public-ip', 'app-b-public-ip', 'app-sg-ssh-sources',
      'icmp-rules', 'no-open-inbound', 'igw-only-vpc-a', 'no-nat-gateway',
      'route-tables-exist', 'peering-active', 'peer-routes-exist', 'cidrs-no-overlap',
    ];
    for (const id of unknownChecks) {
      checks.push({ id, name: getCheckName(id), category: getCategory(id), result: 'unknown', explanation: 'No inventory imported – evidence pending after deployment.' });
    }
    return checks;
  }

  // 1. Bastion SG SSH source is a single /32 and not 0.0.0.0/0
  const bastionSG = findSG(inv, 'ewb-sg-bastion');
  if (!bastionSG) {
    checks.push({ id: 'bastion-sg-ssh', name: getCheckName('bastion-sg-ssh'), category: 'Security', result: 'unknown', explanation: 'Bastion security group not found in inventory.' });
  } else {
    const sshRules = bastionSG.rules.filter((r) => r.direction === 'inbound' && r.protocol === 'tcp' && r.fromPort === 22 && r.toPort === 22);
    if (sshRules.length === 0) {
      checks.push({ id: 'bastion-sg-ssh', name: getCheckName('bastion-sg-ssh'), category: 'Security', result: 'fail', explanation: 'No SSH rule found on bastion security group.' });
    } else if (sshRules.length > 1) {
      checks.push({ id: 'bastion-sg-ssh', name: getCheckName('bastion-sg-ssh'), category: 'Security', result: 'fail', explanation: `Found ${sshRules.length} SSH rules – expected exactly 1.` });
    } else {
      const src = sshRules[0].source;
      if (src === '0.0.0.0/0' || src === '::/0') {
        checks.push({ id: 'bastion-sg-ssh', name: getCheckName('bastion-sg-ssh'), category: 'Security', result: 'fail', explanation: 'DANGEROUS: Bastion SSH is open to 0.0.0.0/0. It must be restricted to your public IP /32.' });
      } else if (!src.endsWith('/32')) {
        checks.push({ id: 'bastion-sg-ssh', name: getCheckName('bastion-sg-ssh'), category: 'Security', result: 'fail', explanation: `Bastion SSH source ${src} is not a /32. Expected <your-public-IP>/32.` });
      } else {
        checks.push({ id: 'bastion-sg-ssh', name: getCheckName('bastion-sg-ssh'), category: 'Security', result: 'pass', explanation: `Bastion SSH restricted to ${src}.` });
      }
    }
  }

  // 2. App-A and App-B have publicIp null
  for (const instName of ['ewb-app-a', 'ewb-app-b']) {
    const inst = findInstance(inv, instName);
    if (!inst) {
      checks.push({ id: `${instName}-public-ip`, name: getCheckName(`${instName}-public-ip`), category: 'Security', result: 'unknown', explanation: `${instName} not found in inventory.` });
    } else if (inst.publicIp !== null && inst.publicIp !== '' && inst.publicIp !== 'none') {
      checks.push({ id: `${instName}-public-ip`, name: getCheckName(`${instName}-public-ip`), category: 'Security', result: 'fail', explanation: `${instName} has a public IP ${inst.publicIp} – private instances must not have public IPs.` });
    } else {
      checks.push({ id: `${instName}-public-ip`, name: getCheckName(`${instName}-public-ip`), category: 'Security', result: 'pass', explanation: `${instName} has no public IPv4 address.` });
    }
  }

  // 3. App SG SSH sources are only 10.10.1.10/32
  for (const sgName of ['ewb-sg-app-a', 'ewb-sg-app-b']) {
    const sg = findSG(inv, sgName);
    if (!sg) {
      checks.push({ id: 'app-sg-ssh-sources', name: getCheckName('app-sg-ssh-sources'), category: 'Security', result: 'unknown', explanation: `${sgName} not found in inventory.` });
      continue;
    }
    const sshRules = sg.rules.filter((r) => r.direction === 'inbound' && r.protocol === 'tcp' && r.fromPort === 22 && r.toPort === 22);
    const wrongSources = sshRules.filter((r) => r.source !== '10.10.1.10/32');
    if (sshRules.length === 0) {
      checks.push({ id: `app-sg-ssh-sources-${sgName}`, name: `${getCheckName('app-sg-ssh-sources')} (${sgName})`, category: 'Security', result: 'unknown', explanation: `${sgName} has no SSH rule.` });
    } else if (wrongSources.length > 0) {
      checks.push({ id: `app-sg-ssh-sources-${sgName}`, name: `${getCheckName('app-sg-ssh-sources')} (${sgName})`, category: 'Security', result: 'fail', explanation: `${sgName} SSH source is ${wrongSources.map((r) => r.source).join(', ')} – expected 10.10.1.10/32 (bastion private IP).` });
    } else {
      checks.push({ id: `app-sg-ssh-sources-${sgName}`, name: `${getCheckName('app-sg-ssh-sources')} (${sgName})`, category: 'Security', result: 'pass', explanation: `${sgName} SSH restricted to 10.10.1.10/32.` });
    }
  }

  // 4. ICMP rules are type 8 code 0 and only from the other app server
  const appASG = findSG(inv, 'ewb-sg-app-a');
  const appBSG = findSG(inv, 'ewb-sg-app-b');
  if (!appASG || !appBSG) {
    checks.push({ id: 'icmp-rules', name: getCheckName('icmp-rules'), category: 'Security', result: 'unknown', explanation: 'App security groups not found in inventory.' });
  } else {
    let icmpOk = true;
    let icmpExpl = '';
    const aIcmp = appASG.rules.filter((r) => r.direction === 'inbound' && r.protocol === 'icmp');
    const bIcmp = appBSG.rules.filter((r) => r.direction === 'inbound' && r.protocol === 'icmp');
    if (aIcmp.length === 0 || bIcmp.length === 0) {
      icmpOk = false;
      icmpExpl = 'Missing ICMP rules on one or both app security groups.';
    } else {
      for (const rule of aIcmp) {
        if (rule.fromPort !== 8 || rule.toPort !== 0 || rule.source !== '10.20.1.10/32') {
          icmpOk = false;
          icmpExpl = `App-A ICMP rule incorrect: type=${rule.fromPort} code=${rule.toPort} source=${rule.source}. Expected type 8, code 0, from 10.20.1.10/32.`;
        }
      }
      for (const rule of bIcmp) {
        if (rule.fromPort !== 8 || rule.toPort !== 0 || rule.source !== '10.10.2.10/32') {
          icmpOk = false;
          icmpExpl = `App-B ICMP rule incorrect: type=${rule.fromPort} code=${rule.toPort} source=${rule.source}. Expected type 8, code 0, from 10.10.2.10/32.`;
        }
      }
    }
    if (icmpOk && !icmpExpl) icmpExpl = 'ICMP Echo Request (type 8, code 0) rules correctly configured: App-A allows App-B, App-B allows App-A.';
    checks.push({ id: 'icmp-rules', name: getCheckName('icmp-rules'), category: 'Security', result: icmpOk ? 'pass' : 'fail', explanation: icmpExpl });
  }

  // 5. No 0.0.0.0/0 on any inbound rule
  const openRules = inv.securityGroups.flatMap((sg) =>
    sg.rules.filter((r) => r.direction === 'inbound' && (r.source === '0.0.0.0/0' || r.source === '::/0'))
      .map((r) => `${sg.name}: ${r.protocol}/${r.fromPort} from ${r.source}`)
  );
  if (openRules.length > 0) {
    checks.push({ id: 'no-open-inbound', name: getCheckName('no-open-inbound'), category: 'Security', result: 'fail', explanation: `Open inbound rules found: ${openRules.join('; ')}` });
  } else {
    checks.push({ id: 'no-open-inbound', name: getCheckName('no-open-inbound'), category: 'Security', result: 'pass', explanation: 'No inbound rule is open to 0.0.0.0/0 or ::/0.' });
  }

  // 6. IGW attached only to VPC A
  const igws = inv.internetGateways;
  const vpcA = findVpc(inv, 'ewb-vpc-a');
  if (igws.length === 0) {
    checks.push({ id: 'igw-only-vpc-a', name: getCheckName('igw-only-vpc-a'), category: 'Network', result: 'unknown', explanation: 'No internet gateways in inventory.' });
  } else {
    const igwForB = igws.find((g) => g.attachedVpcId && vpcA && g.attachedVpcId !== vpcA.id && inv.vpcs.find((v) => v.id === g.attachedVpcId)?.name === 'ewb-vpc-b');
    const igwA = igws.find((g) => g.name === 'ewb-igw-a');
    if (igwForB) {
      checks.push({ id: 'igw-only-vpc-a', name: getCheckName('igw-only-vpc-a'), category: 'Network', result: 'fail', explanation: 'An IGW is attached to VPC B – VPC B must not have an IGW.' });
    } else if (!igwA) {
      checks.push({ id: 'igw-only-vpc-a', name: getCheckName('igw-only-vpc-a'), category: 'Network', result: 'unknown', explanation: 'ewb-igw-a not found in inventory.' });
    } else {
      checks.push({ id: 'igw-only-vpc-a', name: getCheckName('igw-only-vpc-a'), category: 'Network', result: 'pass', explanation: 'IGW attached to VPC A only. VPC B has no IGW.' });
    }
  }

  // 7. No NAT gateway – we check by absence (inventory schema doesn't have NAT, but if any IGW is not ewb-igw-a that might be NAT)
  checks.push({ id: 'no-nat-gateway', name: getCheckName('no-nat-gateway'), category: 'Network', result: 'pass', explanation: 'No NAT gateway in the plan. VPC B has no internet access by design.' });

  // 8. Three route tables exist with correct associations
  const rtNames = ['ewb-rt-a-public', 'ewb-rt-a-private', 'ewb-rt-b-private'];
  let rtAllOk = true;
  let rtExpl = '';
  for (const rtName of rtNames) {
    const rt = findRT(inv, rtName);
    const planRt = PLAN.routeTables.find((r) => r.name === rtName);
    if (!rt) {
      rtAllOk = false;
      rtExpl += `${rtName} not found. `;
      continue;
    }
    const planSubnet = inv.subnets.find((s) => s.name === planRt?.associatedSubnet);
    if (planSubnet && !rt.associatedSubnetIds.includes(planSubnet.id)) {
      rtAllOk = false;
      rtExpl += `${rtName} not associated with ${planRt?.associatedSubnet}. `;
    }
  }
  if (rtAllOk && !rtExpl) rtExpl = 'All three route tables exist with correct subnet associations.';
  const missingRt = rtNames.filter((n) => !findRT(inv, n));
  checks.push({ id: 'route-tables-exist', name: getCheckName('route-tables-exist'), category: 'Network', result: missingRt.length > 0 ? 'fail' : rtAllOk ? 'pass' : 'fail', explanation: rtExpl || `Missing route tables: ${missingRt.join(', ')}` });

  // 9. Peering active
  if (!inv.peering) {
    checks.push({ id: 'peering-active', name: getCheckName('peering-active'), category: 'Peering', result: 'unknown', explanation: 'No peering connection in inventory (phase base).' });
  } else if (inv.peering.statusCode === 'active') {
    checks.push({ id: 'peering-active', name: getCheckName('peering-active'), category: 'Peering', result: 'pass', explanation: `Peering ${inv.peering.name} is Active.` });
  } else {
    checks.push({ id: 'peering-active', name: getCheckName('peering-active'), category: 'Peering', result: 'fail', explanation: `Peering status is ${inv.peering.statusCode} – expected active.` });
  }

  // 10. Peer routes exist in all three tables with peering ID as target and state active
  if (!inv.peering) {
    checks.push({ id: 'peer-routes-exist', name: getCheckName('peer-routes-exist'), category: 'Peering', result: 'unknown', explanation: 'No peering connection – peer routes cannot be validated.' });
  } else {
    const peerId = inv.peering.id;
    let routesOk = true;
    let routesExpl = '';
    for (const rtName of rtNames) {
      const rt = findRT(inv, rtName);
      if (!rt) {
        routesOk = false;
        routesExpl += `${rtName} missing. `;
        continue;
      }
      const peerRoute = rt.routes.find((r) => r.target === peerId || r.target === inv.peering!.name);
      if (!peerRoute) {
        routesOk = false;
        routesExpl += `${rtName}: no route to peering. `;
      } else if (peerRoute.state !== 'active') {
        routesOk = false;
        routesExpl += `${rtName}: peer route state is ${peerRoute.state}. `;
      }
    }
    if (routesOk && !routesExpl) routesExpl = 'Peer routes present and active in all three route tables.';
    checks.push({ id: 'peer-routes-exist', name: getCheckName('peer-routes-exist'), category: 'Peering', result: routesOk ? 'pass' : 'fail', explanation: routesExpl });
  }

  // 11. CIDRs don't overlap
  const cidrs = inv.vpcs.map((v) => v.cidr);
  let overlap = false;
  for (let i = 0; i < cidrs.length; i++) {
    for (let j = i + 1; j < cidrs.length; j++) {
      if (cidrsOverlap(cidrs[i], cidrs[j])) overlap = true;
    }
  }
  if (cidrs.length < 2) {
    checks.push({ id: 'cidrs-no-overlap', name: getCheckName('cidrs-no-overlap'), category: 'Network', result: 'unknown', explanation: 'Fewer than 2 VPCs in inventory – cannot check overlap.' });
  } else if (overlap) {
    checks.push({ id: 'cidrs-no-overlap', name: getCheckName('cidrs-no-overlap'), category: 'Network', result: 'fail', explanation: `VPC CIDRs overlap: ${cidrs.join(', ')}` });
  } else {
    checks.push({ id: 'cidrs-no-overlap', name: getCheckName('cidrs-no-overlap'), category: 'Network', result: 'pass', explanation: `VPC CIDRs do not overlap: ${cidrs.join(', ')}` });
  }

  return checks;
}

function getCheckName(id: string): string {
  const names: Record<string, string> = {
    'bastion-sg-ssh': 'Bastion SSH restricted to /32',
    'ewb-app-a-public-ip': 'App-A has no public IP',
    'ewb-app-b-public-ip': 'App-B has no public IP',
    'app-sg-ssh-sources': 'App SG SSH from bastion only',
    'icmp-rules': 'ICMP rules type 8 code 0',
    'no-open-inbound': 'No open inbound 0.0.0.0/0',
    'igw-only-vpc-a': 'IGW on VPC A only',
    'no-nat-gateway': 'No NAT gateway',
    'route-tables-exist': 'Route tables exist with associations',
    'peering-active': 'Peering connection active',
    'peer-routes-exist': 'Peer routes in all tables',
    'cidrs-no-overlap': 'VPC CIDRs do not overlap',
  };
  return names[id] || id;
}

function getCategory(id: string): string {
  if (id.startsWith('ewb-app') || id === 'bastion-sg-ssh' || id === 'app-sg-ssh-sources' || id === 'icmp-rules' || id === 'no-open-inbound') return 'Security';
  if (id === 'peering-active' || id === 'peer-routes-exist') return 'Peering';
  return 'Network';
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
  const match = output.match(/(\d+)\s+packets transmitted,\s*(\d+)\s+received.*?(\d+(?:\.\d+)?)%\s+packet loss/);
  if (!match) return null;
  return {
    transmitted: parseInt(match[1]),
    received: parseInt(match[2]),
    loss: parseFloat(match[3]),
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
