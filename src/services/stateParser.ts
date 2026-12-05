import { PLAN } from '@/config/plan';
import type { Inventory, InventoryInstance, InventoryRoute, InventorySecurityGroup, InventorySource } from '@/types/inventory';

type JsonRecord = Record<string, unknown>;

const record = (value: unknown): JsonRecord => value && typeof value === 'object' && !Array.isArray(value) ? value as JsonRecord : {};
const array = (value: unknown): unknown[] => Array.isArray(value) ? value : [];
const text = (value: unknown, fallback = ''): string => typeof value === 'string' || typeof value === 'number' ? String(value) : fallback;
const tagsName = (value: unknown): string => {
  if (Array.isArray(value)) {
    const tag = value.find((item) => record(item).Key === 'Name');
    return text(record(tag).Value);
  }
  return text(record(value).Name);
};

function emptyInventory(region: string = PLAN.region, source?: InventorySource): Inventory {
  return { schemaVersion: 1, generatedAt: new Date().toISOString(), region, phase: 'base', source, vpcs: [], subnets: [], internetGateways: [], routeTables: [], securityGroups: [], instances: [], peering: null };
}

function normalizeStateObject(root: JsonRecord, source: 'state' | 'outputs' | 'aws'): Inventory {
  const inv = emptyInventory(PLAN.region, source === 'state' ? 'terraform-state' : source === 'aws' ? 'aws-sdk' : 'terraform-output');
  const resources: Array<{ type: string; name: string; values: JsonRecord }> = [];
  const collectModule = (module: unknown) => {
    const mod = record(module);
    for (const resource of array(mod.resources)) {
      const item = record(resource);
      resources.push({ type: text(item.type), name: text(item.name), values: record(item.instances ? record(array(item.instances)[0]).attributes : item.values) });
    }
    for (const child of array(mod.child_modules)) collectModule(child);
  };
  if (source === 'state') collectModule(root);

  const byType = (type: string) => resources.filter((resource) => resource.type === type);
  const findName = (resourceName: string, value: JsonRecord) => tagsName(value.tags ?? value.Tags) || resourceName;
  const resourceName = (value: JsonRecord) => findName(text(value.__name), value);
  const vpcValues: JsonRecord[] = source === 'aws' ? array(root.Vpcs).map((value) => record(value)) : byType('aws_vpc').map((resource) => ({ ...resource.values, __name: resource.name }));
  inv.vpcs = vpcValues.map((v) => ({ name: resourceName(v), id: text(v.VpcId ?? v.id), cidr: text(v.CidrBlock ?? v.cidr_block), state: text(v.State ?? v.state, 'available') as Inventory['vpcs'][number]['state'] })).filter((v) => v.id);

  const subnetValues: JsonRecord[] = source === 'aws' ? array(root.Subnets).map((value) => record(value)) : byType('aws_subnet').map((resource) => ({ ...resource.values, __name: resource.name }));
  inv.subnets = subnetValues.map((s) => ({ name: resourceName(s), id: text(s.SubnetId ?? s.id), vpcId: text(s.VpcId ?? s.vpc_id), cidr: text(s.CidrBlock ?? s.cidr_block), az: text(s.AvailabilityZone ?? s.availability_zone), mapPublicIpOnLaunch: Boolean(s.MapPublicIpOnLaunch ?? s.map_public_ip_on_launch) })).filter((s) => s.id);

  const igwValues: JsonRecord[] = source === 'aws' ? array(root.InternetGateways).map((value) => record(value)) : byType('aws_internet_gateway').map((resource) => ({ ...resource.values, __name: resource.name }));
  inv.internetGateways = igwValues.map((g) => ({ name: resourceName(g), id: text(g.InternetGatewayId ?? g.id), attachedVpcId: text(array(g.Attachments).map(record)[0]?.VpcId ?? g.vpc_id), state: text(array(g.Attachments).map(record)[0]?.State ?? (g.vpc_id ? 'attached' : 'detached')) })).filter((g) => g.id);

  const routeValues: JsonRecord[] = source === 'aws' ? array(root.RouteTables).map((value) => record(value)) : byType('aws_route_table').map((resource) => ({ ...resource.values, __name: resource.name }));
  inv.routeTables = routeValues.map((rt) => {
    const routes: InventoryRoute[] = array(rt.Routes ?? rt.route).map((item) => {
      const route = record(item);
      const target = text(route.VpcPeeringConnectionId ?? route.NatGatewayId ?? route.GatewayId ?? route.gateway_id ?? route.vpc_peering_connection_id ?? route.nat_gateway_id, 'local');
      return { destination: text(route.DestinationCidrBlock ?? route.cidr_block ?? route.destination_cidr_block), target, state: text(route.State ?? route.state, 'active') as InventoryRoute['state'] };
    }).filter((route) => route.destination);
    return { name: resourceName(rt), id: text(rt.RouteTableId ?? rt.id), vpcId: text(rt.VpcId ?? rt.vpc_id), associatedSubnetIds: array(rt.Associations ?? rt.association).map((a) => record(a).SubnetId ?? record(a).subnet_id).filter((id): id is string => typeof id === 'string'), routes };
  }).filter((rt) => rt.id);
  if (source === 'state') {
    for (const resource of byType('aws_route')) {
      const value = resource.values;
      const table = inv.routeTables.find((candidate) => candidate.id === text(value.route_table_id));
      const destination = text(value.destination_cidr_block ?? value.destination_prefix_list_id);
      if (table && destination) table.routes.push({
        destination,
        target: text(value.vpc_peering_connection_id ?? value.nat_gateway_id ?? value.gateway_id, 'local'),
        state: text(value.state, 'active') as InventoryRoute['state'],
      });
    }
    for (const resource of byType('aws_route_table_association')) {
      const value = resource.values;
      const table = inv.routeTables.find((candidate) => candidate.id === text(value.route_table_id));
      const subnetId = text(value.subnet_id);
      if (table && subnetId && !table.associatedSubnetIds.includes(subnetId)) table.associatedSubnetIds.push(subnetId);
    }
  }

  const sgValues: JsonRecord[] = source === 'aws' ? array(root.SecurityGroups).map((value) => record(value)) : byType('aws_security_group').map((resource) => ({ ...resource.values, __name: resource.name }));
  inv.securityGroups = sgValues.map((sg) => {
    const rules: InventorySecurityGroup['rules'] = [];
    for (const permission of array(sg.IpPermissions ?? sg.ingress)) {
      const rule = record(permission);
      for (const range of array(rule.IpRanges ?? rule.cidr_blocks)) {
        const rangeRecord = record(range);
        rules.push({ direction: 'inbound', protocol: text(rule.IpProtocol ?? rule.protocol), fromPort: Number(rule.FromPort ?? rule.from_port ?? 0), toPort: Number(rule.ToPort ?? rule.to_port ?? 0), source: text(rangeRecord.CidrIp ?? range), description: text(rangeRecord.Description) });
      }
      for (const group of array(rule.UserIdGroupPairs ?? rule.security_groups)) {
        rules.push({ direction: 'inbound', protocol: text(rule.IpProtocol ?? rule.protocol), fromPort: Number(rule.FromPort ?? rule.from_port ?? 0), toPort: Number(rule.ToPort ?? rule.to_port ?? 0), source: text(record(group).GroupId ?? record(group).id), description: '' });
      }
    }
    for (const permission of array(sg.IpPermissionsEgress ?? sg.egress)) {
      const rule = record(permission);
      for (const range of array(rule.IpRanges ?? rule.cidr_blocks)) {
        rules.push({ direction: 'outbound', protocol: text(rule.IpProtocol ?? rule.protocol), fromPort: Number(rule.FromPort ?? rule.from_port ?? 0), toPort: Number(rule.ToPort ?? rule.to_port ?? 0), source: text(record(range).CidrIp ?? range), description: text(record(range).Description) });
      }
    }
    return { name: resourceName(sg), id: text(sg.GroupId ?? sg.id), vpcId: text(sg.VpcId ?? sg.vpc_id), rules };
  }).filter((sg) => sg.id);
  if (source === 'state') {
    for (const resource of resources.filter((item) => item.type === 'aws_vpc_security_group_ingress_rule' || item.type === 'aws_vpc_security_group_egress_rule' || item.type === 'aws_security_group_rule')) {
      const value = resource.values;
      const group = inv.securityGroups.find((candidate) => candidate.id === text(value.security_group_id));
      if (!group) continue;
      const egress = resource.type.endsWith('egress_rule') || value.type === 'egress';
      group.rules.push({
        direction: egress ? 'outbound' : 'inbound',
        protocol: text(value.ip_protocol ?? value.protocol, '-1'),
        fromPort: Number(value.from_port ?? -1),
        toPort: Number(value.to_port ?? -1),
        source: text(value.cidr_ipv4 ?? array(value.cidr_blocks)[0] ?? value.referenced_security_group_id ?? value.source_security_group_id),
        description: text(value.description),
      });
    }
  }

  const instanceValues: JsonRecord[] = source === 'aws'
    ? array(root.Reservations).flatMap((reservation) => array(record(reservation).Instances).map(record))
    : byType('aws_instance').map((resource) => ({ ...resource.values, __name: resource.name }));
  inv.instances = instanceValues.map((i) => ({
    name: resourceName(i), id: text(i.InstanceId ?? i.id),
    state: text(record(i.State).Name ?? i.instance_state, 'pending') as InventoryInstance['state'],
    privateIp: text(i.PrivateIpAddress ?? i.private_ip), publicIp: text(i.PublicIpAddress ?? i.public_ip) || null,
    subnetId: text(i.SubnetId ?? i.subnet_id), securityGroupIds: array(i.SecurityGroups ?? i.vpc_security_group_ids).map((g) => text(record(g).GroupId ?? g)).filter(Boolean),
    instanceType: text(i.InstanceType ?? i.instance_type),
  })).filter((i) => i.id);

  const peerValues: JsonRecord[] = source === 'aws' ? array(root.VpcPeeringConnections).map((value) => record(value)) : byType('aws_vpc_peering_connection').map((resource) => resource.values);
  const peer = peerValues[0];
  if (peer) {
    const status = text(record(peer.Status).Code ?? peer.accept_status, 'pending-acceptance');
    inv.peering = { id: text(peer.VpcPeeringConnectionId ?? peer.id), name: tagsName(peer.Tags ?? peer.tags) || 'ewb-a-b-peer', statusCode: status as NonNullable<Inventory['peering']>['statusCode'], statusMessage: text(record(peer.Status).Message), requesterVpcId: text(record(peer.RequesterVpcInfo).VpcId ?? peer.vpc_id), accepterVpcId: text(record(peer.AccepterVpcInfo).VpcId ?? peer.peer_vpc_id), requesterCidr: text(record(peer.RequesterVpcInfo).CidrBlock ?? peer.cidr_block), accepterCidr: text(record(peer.AccepterVpcInfo).CidrBlock ?? peer.peer_cidr_block) };
  }
  if (source === 'state' || 'NatGateways' in root) {
    const natValues: JsonRecord[] = source === 'aws' ? array(root.NatGateways).map((value) => record(value)) : byType('aws_nat_gateway').map((resource) => resource.values);
    inv.natGateways = natValues.map((n) => ({ id: text(n.NatGatewayId ?? n.id), state: text(n.State ?? n.state), vpcId: text(n.VpcId ?? n.vpc_id) })).filter((n) => n.id);
  }
  if (source === 'state' || 'Addresses' in root) {
    const eipValues: JsonRecord[] = source === 'aws' ? array(root.Addresses).map((value) => record(value)) : byType('aws_eip').map((resource) => resource.values);
    inv.elasticIps = eipValues.map((e) => ({ allocationId: text(e.AllocationId ?? e.allocation_id), associationId: text(e.AssociationId ?? e.association_id), publicIp: text(e.PublicIp ?? e.public_ip) })).filter((e) => e.allocationId || e.publicIp);
  }
  inv.phase = inv.peering ? 'peering' : 'base';
  return inv;
}

const OUTPUT_TO_ID: Record<string, { type: string; name: string }> = {
  vpc_a_id: { type: 'aws_vpc', name: 'ewb-vpc-a' }, vpc_b_id: { type: 'aws_vpc', name: 'ewb-vpc-b' },
  public_subnet_id: { type: 'aws_subnet', name: 'ewb-a-public' }, private_a_subnet_id: { type: 'aws_subnet', name: 'ewb-a-private' }, private_b_subnet_id: { type: 'aws_subnet', name: 'ewb-b-private' },
  rt_a_public_id: { type: 'aws_route_table', name: 'ewb-rt-a-public' }, rt_a_private_id: { type: 'aws_route_table', name: 'ewb-rt-a-private' }, rt_b_private_id: { type: 'aws_route_table', name: 'ewb-rt-b-private' },
  sg_bastion_id: { type: 'aws_security_group', name: 'ewb-sg-bastion' }, sg_app_a_id: { type: 'aws_security_group', name: 'ewb-sg-app-a' }, sg_app_b_id: { type: 'aws_security_group', name: 'ewb-sg-app-b' },
  bastion_instance_id: { type: 'aws_instance', name: 'ewb-bastion' }, app_a_instance_id: { type: 'aws_instance', name: 'ewb-app-a' }, app_b_instance_id: { type: 'aws_instance', name: 'ewb-app-b' },
};

function parseOutputs(root: JsonRecord): Inventory {
  const outputs = record(root.outputs ?? root);
  const values: JsonRecord = {};
  for (const [key, output] of Object.entries(outputs)) {
    const outputRecord = record(output);
    values[key] = Object.prototype.hasOwnProperty.call(outputRecord, 'value') ? outputRecord.value : output;
  }
  const inv = emptyInventory(text(values.region, 'Unknown / not supplied'), 'terraform-output');
  const hasOutput = (key: string) => Object.prototype.hasOwnProperty.call(values, key) && values[key] !== undefined;
  const id = (key: string) => text(values[key]);
  const value = (key: string) => hasOutput(key) ? text(values[key]) : '';
  const outputBoolean = (key: string) => typeof values[key] === 'boolean' ? values[key] as boolean : null;
  const publicIp = (key: string): string | null | undefined => hasOutput(key) ? id(key) || null : undefined;
  const vpcs = [
    { name: 'ewb-vpc-a', id: id('vpc_a_id'), cidr: value('vpc_a_cidr') },
    { name: 'ewb-vpc-b', id: id('vpc_b_id'), cidr: value('vpc_b_cidr') },
  ];
  inv.vpcs = vpcs.filter((vpc) => vpc.id).map((vpc) => ({ ...vpc, state: 'unknown' as const }));
  inv.subnets = PLAN.subnets.map((subnet, index) => ({
    name: subnet.name,
    id: id(['public_subnet_id', 'private_a_subnet_id', 'private_b_subnet_id'][index]),
    vpcId: id(index === 2 ? 'vpc_b_id' : 'vpc_a_id'),
    cidr: value([ 'public_subnet_cidr', 'private_a_subnet_cidr', 'private_b_subnet_cidr' ][index]),
    az: value([ 'public_subnet_az', 'private_a_subnet_az', 'private_b_subnet_az' ][index]),
    mapPublicIpOnLaunch: outputBoolean([ 'public_subnet_map_public_ip_on_launch', 'private_a_subnet_map_public_ip_on_launch', 'private_b_subnet_map_public_ip_on_launch' ][index]),
  })).filter((subnet) => subnet.id);
  inv.routeTables = PLAN.routeTables.map((table, index) => ({
    name: table.name,
    id: id(['rt_a_public_id', 'rt_a_private_id', 'rt_b_private_id'][index]),
    vpcId: id(index === 2 ? 'vpc_b_id' : 'vpc_a_id'),
    associatedSubnetIds: [],
    routes: [],
  })).filter((table) => table.id);
  inv.securityGroups = PLAN.securityGroups.map((group, index) => ({
    name: group.name,
    id: id(['sg_bastion_id', 'sg_app_a_id', 'sg_app_b_id'][index]),
    vpcId: id(index === 2 ? 'vpc_b_id' : 'vpc_a_id'),
    rules: [],
  })).filter((group) => group.id);
  inv.instances = PLAN.instances.map((instance, index) => ({
    name: instance.name,
    id: id(['bastion_instance_id', 'app_a_instance_id', 'app_b_instance_id'][index]),
    state: 'unknown' as const,
    privateIp: value(['bastion_private_ip', 'app_a_private_ip', 'app_b_private_ip'][index]),
    publicIp: publicIp(index === 0 ? 'bastion_public_ip' : ['bastion_public_ip', 'app_a_public_ip', 'app_b_public_ip'][index]),
    subnetId: id(['public_subnet_id', 'private_a_subnet_id', 'private_b_subnet_id'][index]),
    securityGroupIds: [],
    instanceType: value(['bastion_instance_type', 'app_a_instance_type', 'app_b_instance_type'][index]),
  })).filter((instance) => instance.id);
  const peeringId = id('peering_id');
  if (peeringId && peeringId !== 'null') {
    const possibleStatus = value('peering_status');
    const validStatuses: NonNullable<Inventory['peering']>['statusCode'][] = ['active', 'pending-acceptance', 'provisioning', 'failed', 'rejected', 'deleted', 'unknown'];
    const statusCode = validStatuses.includes(possibleStatus as NonNullable<Inventory['peering']>['statusCode'])
      ? possibleStatus as NonNullable<Inventory['peering']>['statusCode']
      : 'unknown';
    inv.peering = {
      id: peeringId,
      name: 'ewb-a-b-peer',
      statusCode,
      statusMessage: statusCode === 'unknown' ? 'Peering status not supplied by terraform output -json.' : 'Status supplied by Terraform output.',
      requesterVpcId: id('vpc_a_id'),
      accepterVpcId: id('vpc_b_id'),
      requesterCidr: value('vpc_a_cidr'),
      accepterCidr: value('vpc_b_cidr'),
    };
  }
  inv.phase = inv.peering ? 'peering' : 'base';
  return inv;
}

export function parseInfrastructureJson(textValue: string): Inventory {
  let parsed: unknown;
  try { parsed = JSON.parse(textValue); } catch (error) { throw new Error(`Invalid JSON: ${error instanceof Error ? error.message : 'parse error'}`); }
  const root = record(parsed);
  if (root.schemaVersion === 1 && Array.isArray(root.vpcs)) return { ...parsed as Inventory, source: 'inventory-json' };
  if (root.values || Array.isArray(root.resources)) return normalizeStateObject(root.values ? record(root.values).root_module ? record(root.values).root_module as JsonRecord : record(root.values) : root, 'state');
  if (root.outputs) return parseOutputs(root);
  if (root.Vpcs || root.Subnets || root.Reservations || root.RouteTables || root.VpcPeeringConnections) return normalizeStateObject(root, 'aws');
  if (Object.keys(root).some((key) => key in OUTPUT_TO_ID)) return parseOutputs(root);
  throw new Error('Unsupported JSON. Provide inventory JSON, terraform.tfstate, terraform output -json, or combined AWS EC2 describe responses.');
}

export function createDemoInventory(): Inventory {
  const inv = parseOutputs({
    region: { value: PLAN.region }, vpc_a_id: { value: 'vpc-0a10a000000000001' }, vpc_b_id: { value: 'vpc-0b20b000000000002' },
    public_subnet_id: { value: 'subnet-0a100000000000001' }, private_a_subnet_id: { value: 'subnet-0a200000000000002' }, private_b_subnet_id: { value: 'subnet-0b200000000000003' },
    rt_a_public_id: { value: 'rtb-0a100000000000001' }, rt_a_private_id: { value: 'rtb-0a200000000000002' }, rt_b_private_id: { value: 'rtb-0b200000000000003' },
    sg_bastion_id: { value: 'sg-0ba57000000000001' }, sg_app_a_id: { value: 'sg-0aa00000000000002' }, sg_app_b_id: { value: 'sg-0bb00000000000003' },
    bastion_instance_id: { value: 'i-0ba57000000000001' }, app_a_instance_id: { value: 'i-0aa00000000000002' }, app_b_instance_id: { value: 'i-0bb00000000000003' },
    bastion_public_ip: { value: '203.0.113.10' }, peering_enabled: { value: true }, peering_id: { value: 'pcx-0ab00000000000001' },
  });
  inv.sample = true;
  inv.source = 'demo';
  inv.generatedAt = new Date().toISOString();
  inv.region = PLAN.region;
  inv.vpcs = PLAN.vpcs.map((vpc, index) => ({
    name: vpc.name,
    id: ['vpc-0a10a000000000001', 'vpc-0b20b000000000002'][index],
    cidr: vpc.cidr,
    state: 'available' as const,
  }));
  inv.subnets = PLAN.subnets.map((subnet, index) => ({
    name: subnet.name,
    id: ['subnet-0a100000000000001', 'subnet-0a200000000000002', 'subnet-0b200000000000003'][index],
    vpcId: index === 2 ? 'vpc-0b20b000000000002' : 'vpc-0a10a000000000001',
    cidr: subnet.cidr,
    az: subnet.az,
    mapPublicIpOnLaunch: subnet.mapPublicIpOnLaunch,
  }));
  inv.internetGateways = [{ name: 'ewb-igw-a', id: 'igw-0a100000000000001', attachedVpcId: 'vpc-0a10a000000000001', state: 'attached' }];
  inv.routeTables = PLAN.routeTables.map((table, index) => ({
    name: table.name, id: ['rtb-0a100000000000001', 'rtb-0a200000000000002', 'rtb-0b200000000000003'][index],
    vpcId: index === 2 ? 'vpc-0b20b000000000002' : 'vpc-0a10a000000000001',
    associatedSubnetIds: [inv.subnets.find((subnet) => subnet.name === table.associatedSubnet)?.id || ''],
    routes: table.routes.map((route) => ({ destination: route.destination, target: route.target === 'ewb-a-b-peer' ? 'pcx-0ab00000000000001' : route.target === 'ewb-igw-a' ? 'igw-0a100000000000001' : 'local', state: 'active' })),
  }));
  inv.securityGroups = PLAN.securityGroups.map((group, index) => ({
    name: group.name, id: ['sg-0ba57000000000001', 'sg-0aa00000000000002', 'sg-0bb00000000000003'][index], vpcId: index === 2 ? 'vpc-0b20b000000000002' : 'vpc-0a10a000000000001',
    rules: group.rules.map((rule) => ({ ...rule, source: rule.source.includes('student') ? '198.51.100.10/32' : rule.source })),
  }));
  inv.instances = PLAN.instances.map((instance, index) => ({ name: instance.name, id: ['i-0ba57000000000001', 'i-0aa00000000000002', 'i-0bb00000000000003'][index], state: 'running', privateIp: instance.privateIp, publicIp: index === 0 ? '203.0.113.10' : null, subnetId: inv.subnets[index]?.id || '', securityGroupIds: [inv.securityGroups[index]?.id || ''], instanceType: instance.instanceType }));
  if (inv.peering) {
    inv.peering.statusCode = 'active';
    inv.peering.statusMessage = 'Demo state: peering active.';
  }
  inv.phase = 'peering';
  inv.natGateways = [];
  inv.elasticIps = [];
  return inv;
}

export function createSampleTerraformStateJson(adminCidr = '198.51.100.10/32'): string {
  const vpcA = 'vpc-0a1b2c3d4e5f00001';
  const vpcB = 'vpc-0a1b2c3d4e5f00002';
  const igw = 'igw-0a1b2c3d4e5f00003';
  const publicSubnet = 'subnet-0a1b2c3d4e5f00004';
  const privateSubnetA = 'subnet-0a1b2c3d4e5f00005';
  const privateSubnetB = 'subnet-0a1b2c3d4e5f00006';
  const publicRouteTable = 'rtb-0a1b2c3d4e5f00007';
  const privateRouteTableA = 'rtb-0a1b2c3d4e5f00008';
  const privateRouteTableB = 'rtb-0a1b2c3d4e5f00009';
  const bastionGroup = 'sg-0a1b2c3d4e5f00010';
  const appGroupA = 'sg-0a1b2c3d4e5f00011';
  const appGroupB = 'sg-0a1b2c3d4e5f00012';
  const peeringId = 'pcx-09999999999999999';
  const tags = (name: string) => ({ Name: name, Project: 'EWB-VPC-Peering' });
  const resource = (type: string, name: string, attributes: JsonRecord) => ({
    mode: 'managed',
    type,
    name,
    provider: 'registry.terraform.io/hashicorp/aws',
    instances: [{ schema_version: 0, attributes }],
  });
  const groupRule = (groupId: string, name: string, direction: 'ingress' | 'egress', protocol: string, fromPort: number, toPort: number, source: string) =>
    resource(`aws_vpc_security_group_${direction}_rule`, name, {
      id: `sgr-${name.replace(/[^a-z0-9]/gi, '').padEnd(17, '0').slice(0, 17)}`,
      security_group_id: groupId,
      ip_protocol: protocol,
      from_port: fromPort,
      to_port: toPort,
      cidr_ipv4: source,
      description: name,
    });

  const resources = [
    resource('aws_vpc', 'vpc_a', { id: vpcA, cidr_block: '10.10.0.0/16', state: 'available', tags: tags('ewb-vpc-a') }),
    resource('aws_vpc', 'vpc_b', { id: vpcB, cidr_block: '10.20.0.0/16', state: 'available', tags: tags('ewb-vpc-b') }),
    resource('aws_subnet', 'public_a', { id: publicSubnet, vpc_id: vpcA, cidr_block: '10.10.1.0/24', availability_zone: 'ap-south-1a', map_public_ip_on_launch: true, tags: tags('ewb-a-public') }),
    resource('aws_subnet', 'private_a', { id: privateSubnetA, vpc_id: vpcA, cidr_block: '10.10.2.0/24', availability_zone: 'ap-south-1a', map_public_ip_on_launch: false, tags: tags('ewb-a-private') }),
    resource('aws_subnet', 'private_b', { id: privateSubnetB, vpc_id: vpcB, cidr_block: '10.20.1.0/24', availability_zone: 'ap-south-1a', map_public_ip_on_launch: false, tags: tags('ewb-b-private') }),
    resource('aws_internet_gateway', 'igw_a', { id: igw, vpc_id: vpcA, tags: tags('ewb-igw-a') }),
    resource('aws_route_table', 'rt_a_public', { id: publicRouteTable, vpc_id: vpcA, tags: tags('ewb-rt-a-public'), route: [{ cidr_block: '10.10.0.0/16', gateway_id: 'local', state: 'active' }] }),
    resource('aws_route_table', 'rt_a_private', { id: privateRouteTableA, vpc_id: vpcA, tags: tags('ewb-rt-a-private'), route: [{ cidr_block: '10.10.0.0/16', gateway_id: 'local', state: 'active' }] }),
    resource('aws_route_table', 'rt_b_private', { id: privateRouteTableB, vpc_id: vpcB, tags: tags('ewb-rt-b-private'), route: [{ cidr_block: '10.20.0.0/16', gateway_id: 'local', state: 'active' }] }),
    resource('aws_route_table_association', 'a_public', { id: 'rtbassoc-0a1b2c3d4e5f00014', route_table_id: publicRouteTable, subnet_id: publicSubnet }),
    resource('aws_route_table_association', 'a_private', { id: 'rtbassoc-0a1b2c3d4e5f00015', route_table_id: privateRouteTableA, subnet_id: privateSubnetA }),
    resource('aws_route_table_association', 'b_private', { id: 'rtbassoc-0a1b2c3d4e5f00016', route_table_id: privateRouteTableB, subnet_id: privateSubnetB }),
    resource('aws_route', 'a_public_default', { id: `${publicRouteTable}_0.0.0.0/0`, route_table_id: publicRouteTable, destination_cidr_block: '0.0.0.0/0', gateway_id: igw, state: 'active' }),
    resource('aws_route', 'a_private_to_b', { id: `${privateRouteTableA}_10.20.0.0/16`, route_table_id: privateRouteTableA, destination_cidr_block: '10.20.0.0/16', vpc_peering_connection_id: peeringId, state: 'active' }),
    resource('aws_route', 'b_private_to_a', { id: `${privateRouteTableB}_10.10.0.0/16`, route_table_id: privateRouteTableB, destination_cidr_block: '10.10.0.0/16', vpc_peering_connection_id: peeringId, state: 'active' }),
    resource('aws_security_group', 'bastion', { id: bastionGroup, name: 'bastion-sg', group_name: 'bastion-sg', vpc_id: vpcA, tags: tags('ewb-sg-bastion'), ingress: [], egress: [] }),
    resource('aws_security_group', 'app_a', { id: appGroupA, name: 'app-a-sg', group_name: 'app-a-sg', vpc_id: vpcA, tags: tags('ewb-sg-app-a'), ingress: [], egress: [] }),
    resource('aws_security_group', 'app_b', { id: appGroupB, name: 'app-b-sg', group_name: 'app-b-sg', vpc_id: vpcB, tags: tags('ewb-sg-app-b'), ingress: [], egress: [] }),
    groupRule(bastionGroup, 'bastion_ssh_admin', 'ingress', 'tcp', 22, 22, adminCidr),
    groupRule(appGroupA, 'app_a_ssh_bastion_subnet', 'ingress', 'tcp', 22, 22, '10.10.1.0/24'),
    groupRule(appGroupA, 'app_a_icmp_from_b', 'ingress', 'icmp', 8, 0, '10.20.1.10/32'),
    groupRule(appGroupB, 'app_b_ssh_vpc_a', 'ingress', 'tcp', 22, 22, '10.10.0.0/16'),
    resource('aws_vpc_security_group_ingress_rule', 'app_b_icmp_from_a', {
      id: 'sgr-0a1b2c3d4e5f00013',
      security_group_id: appGroupB,
      ip_protocol: 'icmp',
      from_port: 8,
      to_port: 0,
      referenced_security_group_id: appGroupA,
      description: 'ICMP from App-A SG',
    }),
    groupRule(bastionGroup, 'bastion_egress_all', 'egress', '-1', -1, -1, '0.0.0.0/0'),
    groupRule(appGroupA, 'app_a_egress_all', 'egress', '-1', -1, -1, '0.0.0.0/0'),
    groupRule(appGroupB, 'app_b_egress_all', 'egress', '-1', -1, -1, '0.0.0.0/0'),
    resource('aws_instance', 'bastion', { id: 'i-01111111111111111', instance_state: 'running', private_ip: '10.10.1.10', public_ip: '13.233.45.67', subnet_id: publicSubnet, vpc_security_group_ids: [bastionGroup], instance_type: 't3.micro', tags: tags('ewb-bastion') }),
    resource('aws_instance', 'app_a', { id: 'i-02222222222222222', instance_state: 'running', private_ip: '10.10.2.10', public_ip: '', subnet_id: privateSubnetA, vpc_security_group_ids: [appGroupA], instance_type: 't3.micro', tags: tags('ewb-app-a') }),
    resource('aws_instance', 'app_b', { id: 'i-03333333333333333', instance_state: 'running', private_ip: '10.20.1.10', public_ip: '', subnet_id: privateSubnetB, vpc_security_group_ids: [appGroupB], instance_type: 't3.micro', tags: tags('ewb-app-b') }),
    resource('aws_vpc_peering_connection', 'peer', { id: peeringId, vpc_id: vpcA, peer_vpc_id: vpcB, cidr_block: '10.10.0.0/16', peer_cidr_block: '10.20.0.0/16', accept_status: 'active', tags: tags('ewb-a-b-peer') }),
  ];

  return JSON.stringify({
    version: 4,
    terraform_version: '1.9.0',
    serial: 1,
    lineage: 'sample-ewb-vpc-peering',
    outputs: {},
    resources,
  }, null, 2);
}
