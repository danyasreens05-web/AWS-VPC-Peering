export const PLAN = {
  project: {
    name: 'EWB-VPC-Peering',
    student: '<student name>',
    tagKey: 'Project',
    tagValue: 'EWB-VPC-Peering',
    course: 'EWB Courses',
    fullTitle: 'AWS VPC Peering – Connect Two VPCs and Prove Private Connectivity',
  },
  region: 'ap-south-1',
  regionName: 'Mumbai',
  vpcs: [
    { name: 'ewb-vpc-a', cidr: '10.10.0.0/16', purpose: 'Hosts the public bastion and private App-A instance' },
    { name: 'ewb-vpc-b', cidr: '10.20.0.0/16', purpose: 'Hosts the private App-B instance only' },
  ],
  subnets: [
    { name: 'ewb-a-public', vpcName: 'ewb-vpc-a', cidr: '10.10.1.0/24', az: 'ap-south-1a', mapPublicIpOnLaunch: true, purpose: 'Bastion host subnet with public IPs' },
    { name: 'ewb-a-private', vpcName: 'ewb-vpc-a', cidr: '10.10.2.0/24', az: 'ap-south-1a', mapPublicIpOnLaunch: false, purpose: 'Private subnet for App-A' },
    { name: 'ewb-b-private', vpcName: 'ewb-vpc-b', cidr: '10.20.1.0/24', az: 'ap-south-1a', mapPublicIpOnLaunch: false, purpose: 'Private subnet for App-B' },
  ],
  internetGateways: [
    { name: 'ewb-igw-a', vpcName: 'ewb-vpc-a', state: 'attached', purpose: 'Internet gateway for VPC A only (public subnet)' },
  ],
  routeTables: [
    {
      name: 'ewb-rt-a-public', vpcName: 'ewb-vpc-a', associatedSubnet: 'ewb-a-public', purpose: 'Public subnet routing – bastion reaches internet and VPC B via peering',
      routes: [
        { destination: '10.10.0.0/16', target: 'local', state: 'active', phase: 1, explanation: 'Local VPC A traffic' },
        { destination: '0.0.0.0/0', target: 'ewb-igw-a', state: 'active', phase: 1, explanation: 'Internet access for the public subnet' },
        { destination: '10.20.0.0/16', target: 'ewb-a-b-peer', state: 'active', phase: 2, explanation: 'Route to VPC B over peering – needed because ProxyJump makes the bastion open SSH to App-B' },
      ],
    },
    {
      name: 'ewb-rt-a-private', vpcName: 'ewb-vpc-a', associatedSubnet: 'ewb-a-private', purpose: 'Private subnet routing – App-A reaches VPC B via peering',
      routes: [
        { destination: '10.10.0.0/16', target: 'local', state: 'active', phase: 1, explanation: 'Local VPC A traffic' },
        { destination: '10.20.0.0/16', target: 'ewb-a-b-peer', state: 'active', phase: 2, explanation: 'Route to VPC B over peering' },
      ],
    },
    {
      name: 'ewb-rt-b-private', vpcName: 'ewb-vpc-b', associatedSubnet: 'ewb-b-private', purpose: 'Private subnet routing – App-B reaches VPC A via peering (return route)',
      routes: [
        { destination: '10.20.0.0/16', target: 'local', state: 'active', phase: 1, explanation: 'Local VPC B traffic' },
        { destination: '10.10.0.0/16', target: 'ewb-a-b-peer', state: 'active', phase: 2, explanation: 'Return route to VPC A over peering – without this, replies from App-B never reach App-A' },
      ],
    },
  ],
  instances: [
    {
      name: 'ewb-bastion', vpcName: 'ewb-vpc-a', subnetName: 'ewb-a-public', privateIp: '10.10.1.10', publicIp: true,
      instanceType: 't3.micro', ami: 'Amazon Linux 2023', user: 'ec2-user', keyPair: 'ewb-lab',
      securityGroup: 'ewb-sg-bastion', purpose: 'The only publicly reachable host – SSH jump point for private instances',
    },
    {
      name: 'ewb-app-a', vpcName: 'ewb-vpc-a', subnetName: 'ewb-a-private', privateIp: '10.10.2.10', publicIp: false,
      instanceType: 't3.micro', ami: 'Amazon Linux 2023', user: 'ec2-user', keyPair: 'ewb-lab',
      securityGroup: 'ewb-sg-app-a', purpose: 'Private application server in VPC A – ping source for the forward test',
    },
    {
      name: 'ewb-app-b', vpcName: 'ewb-vpc-b', subnetName: 'ewb-b-private', privateIp: '10.20.1.10', publicIp: false,
      instanceType: 't3.micro', ami: 'Amazon Linux 2023', user: 'ec2-user', keyPair: 'ewb-lab',
      securityGroup: 'ewb-sg-app-b', purpose: 'Private application server in VPC B – ping target for the forward test',
    },
  ],
  securityGroups: [
    {
      name: 'ewb-sg-bastion', vpcName: 'ewb-vpc-a', attachedInstance: 'ewb-bastion', purpose: 'Restricts SSH to the student public IP only',
      rules: [
        { direction: 'inbound', protocol: 'tcp', fromPort: 22, toPort: 22, source: '<student public IPv4>/32', description: 'SSH from student public IP only' },
      ],
    },
    {
      name: 'ewb-sg-app-a', vpcName: 'ewb-vpc-a', attachedInstance: 'ewb-app-a', purpose: 'Allows SSH from the bastion and ICMP from App-B',
      rules: [
        { direction: 'inbound', protocol: 'tcp', fromPort: 22, toPort: 22, source: '10.10.1.10/32', description: 'SSH from the bastion private IP only' },
        { direction: 'inbound', protocol: 'icmp', fromPort: 8, toPort: 0, source: '10.20.1.10/32', description: 'ICMP Echo Request from App-B (reverse ping)' },
      ],
    },
    {
      name: 'ewb-sg-app-b', vpcName: 'ewb-vpc-b', attachedInstance: 'ewb-app-b', purpose: 'Allows SSH from the bastion and ICMP from App-A',
      rules: [
        { direction: 'inbound', protocol: 'tcp', fromPort: 22, toPort: 22, source: '10.10.1.10/32', description: 'SSH from the bastion private IP only' },
        { direction: 'inbound', protocol: 'icmp', fromPort: 8, toPort: 0, source: '10.10.2.10/32', description: 'ICMP Echo Request from App-A (forward ping)' },
      ],
    },
  ],
  peering: {
    name: 'ewb-a-b-peer',
    requester: 'ewb-vpc-a',
    accepter: 'ewb-vpc-b',
    requesterCidr: '10.10.0.0/16',
    accepterCidr: '10.20.0.0/16',
    sameAccount: true,
    sameRegion: true,
    targetStatus: 'active',
    purpose: 'Allows private traffic between VPC A and VPC B',
  },
  deploymentSteps: [
    { id: 1, name: 'Prerequisites', script: 'check-prerequisites.sh', description: 'Verify AWS CLI, Terraform, and SSH are installed and configured', phase: 'pre' },
    { id: 2, name: 'AWS configuration', script: null, description: 'Configure AWS CLI credentials and set the region to ap-south-1', phase: 'pre' },
    { id: 3, name: 'Terraform init', script: null, description: 'Initialize the Terraform working directory', phase: 'pre' },
    { id: 4, name: 'Base infrastructure', script: 'deploy-base.sh', description: 'Deploy VPCs, subnets, IGW, route tables, security groups, and EC2 instances', phase: 'base' },
    { id: 5, name: 'Baseline test', script: null, description: 'Confirm App-A cannot reach App-B before peering is established', phase: 'base' },
    { id: 6, name: 'Enable peering', script: 'enable-peering.sh', description: 'Create and accept the VPC peering connection between VPC A and VPC B', phase: 'peering' },
    { id: 7, name: 'Validate routes', script: 'validate-network.sh', description: 'Confirm peer routes are present and active in all three route tables', phase: 'peering' },
    { id: 8, name: 'Run connectivity tests', script: 'test-connectivity.sh', description: 'Run forward ping, reverse ping, and private SSH tests through the bastion', phase: 'peering' },
    { id: 9, name: 'Capture evidence', script: 'collect-inventory.sh', description: 'Collect inventory and capture terminal output/screenshots for the report', phase: 'peering' },
    { id: 10, name: 'Cleanup', script: 'cleanup.sh', description: 'Destroy all resources to stop AWS charges', phase: 'cleanup' },
  ],
  sshConfig: {
    keyPair: 'ewb-lab',
    keyFile: '~/.ssh/ewb-lab.pem',
    user: 'ec2-user',
    hosts: [
      { alias: 'ewb-bastion', hostName: '<BASTION_PUBLIC_IP>', proxyJump: null },
      { alias: 'ewb-app-a', hostName: '10.10.2.10', proxyJump: 'ewb-bastion' },
      { alias: 'ewb-app-b', hostName: '10.20.1.10', proxyJump: 'ewb-bastion' },
    ],
  },
  costWarning: 'Cost warning: EC2, EBS and public IPv4 addresses can incur AWS charges. Run the cleanup when finished.',
} as const;

export type Plan = typeof PLAN;
