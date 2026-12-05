export type VpcState = 'available' | 'pending' | 'deleted' | 'unknown';
export type InstanceState = 'running' | 'stopped' | 'terminated' | 'pending' | 'stopping' | 'unknown';
export type PeeringStatusCode = 'active' | 'pending-acceptance' | 'provisioning' | 'failed' | 'rejected' | 'deleted' | 'unknown';
export type Phase = 'base' | 'peering';
export type RouteState = 'active' | 'blackhole' | 'pending' | 'unknown';
export type InventorySource = 'terraform-state' | 'terraform-output' | 'aws-sdk' | 'inventory-json' | 'demo';

export interface InventoryVpc {
  name: string;
  id: string;
  cidr: string;
  state: VpcState;
}

export interface InventorySubnet {
  name: string;
  id: string;
  vpcId: string;
  cidr: string;
  az: string;
  mapPublicIpOnLaunch: boolean | null;
}

export interface InventoryIgw {
  name: string;
  id: string;
  attachedVpcId: string;
  state: string;
}

export interface InventoryRoute {
  destination: string;
  target: string;
  state: RouteState;
}

export interface InventoryRouteTable {
  name: string;
  id: string;
  vpcId: string;
  associatedSubnetIds: string[];
  routes: InventoryRoute[];
}

export interface InventorySecurityRule {
  direction: 'inbound' | 'outbound';
  protocol: string;
  fromPort: number;
  toPort: number;
  source: string;
  description: string;
}

export interface InventorySecurityGroup {
  name: string;
  id: string;
  vpcId: string;
  rules: InventorySecurityRule[];
}

export interface InventoryInstance {
  name: string;
  id: string;
  state: InstanceState;
  privateIp: string;
  publicIp: string | null | undefined;
  subnetId: string;
  securityGroupIds: string[];
  instanceType: string;
}

export interface InventoryPeering {
  id: string;
  name: string;
  statusCode: PeeringStatusCode;
  statusMessage: string;
  requesterVpcId: string;
  accepterVpcId: string;
  requesterCidr: string;
  accepterCidr: string;
}

export interface Inventory {
  schemaVersion: number;
  generatedAt: string;
  region: string;
  phase: Phase;
  source?: InventorySource;
  sample?: boolean;
  vpcs: InventoryVpc[];
  subnets: InventorySubnet[];
  internetGateways: InventoryIgw[];
  routeTables: InventoryRouteTable[];
  securityGroups: InventorySecurityGroup[];
  instances: InventoryInstance[];
  peering: InventoryPeering | null;
  natGateways?: { id: string; state: string; vpcId?: string }[];
  elasticIps?: { allocationId: string; associationId: string; publicIp: string }[];
}

export interface DashboardSettings {
  region: string;
  profile: string;
  terraformPath: string;
  adminCidr: string;
  mode: 'demo' | 'live';
}

export type DeployStatus = 'NOT_DEPLOYED' | 'DEPLOYING' | 'ACTIVE' | 'FAILED' | 'DESTROYED' | 'UNKNOWN';

export type CheckResult = 'pass' | 'fail' | 'unknown';

export interface ValidationCheck {
  id: string;
  name: string;
  category: string;
  result: CheckResult;
  explanation: string;
}

export type TestStatus = 'not-run' | 'passed-manual' | 'passed-automated' | 'failed' | 'simulated';

export interface TestRecord {
  id: string;
  name: string;
  status: TestStatus;
  simulationOutcome?: 'pass' | 'fail' | 'unknown';
  location: string;
  actualOutput: string;
  parsedResult?: { transmitted: number; received: number; loss: number };
  timestamp: string | null;
  screenshotIds: string[];
  screenshotDataUrls: string[];
  notes: string;
}

export interface ActivityLogEntry {
  id: string;
  action: string;
  detail: string;
  timestamp: string;
}

export interface DocumentationFormData {
  fullName: string;
  batch: string;
  projectTitle: string;
  region: string;
  completionDate: string;
  learningOutcomes: string;
  conclusion: string;
}

export interface CleanupEvidence {
  timestamp: string;
  output: string;
  screenshotIds: string[];
}
