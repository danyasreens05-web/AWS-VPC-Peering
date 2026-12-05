import { useState, type KeyboardEvent } from 'react';
import { useApp } from '@/hooks/useApp';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { X } from 'lucide-react';
import { cn } from '@/utils/cn';

type NodeId = 'laptop' | 'igw' | 'bastion' | 'appA' | 'appB' | 'peering' | 'vpcA' | 'vpcB';

interface NodeInfo {
  id: NodeId;
  label: string;
  configured: { key: string; value: string }[];
  retrieved: { key: string; value: string }[];
}

export function ArchitectureDiagram() {
  const { inventory } = useApp();
  const [view, setView] = useState<'phase1' | 'phase2'>('phase2');
  const [selected, setSelected] = useState<NodeInfo | null>(null);

  const peeringActive = inventory?.peering?.statusCode === 'active';

  const vpcAId = inventory?.vpcs.find((v) => v.name === 'ewb-vpc-a')?.id;
  const vpcBId = inventory?.vpcs.find((v) => v.name === 'ewb-vpc-b')?.id;
  const igwId = inventory?.internetGateways.find((g) => g.name === 'ewb-igw-a')?.id;
  const bastion = inventory?.instances.find((i) => i.name === 'ewb-bastion');
  const appA = inventory?.instances.find((i) => i.name === 'ewb-app-a');
  const appB = inventory?.instances.find((i) => i.name === 'ewb-app-b');
  const peering = inventory?.peering;
  const displayState = (value: string | undefined) => value && value !== 'unknown' ? value : 'Unknown / not supplied';
  const displayPublicIp = (value: string | null | undefined) => value === undefined ? 'Unknown / not supplied' : value || 'None';
  const routeTable = (name: string) => inventory?.routeTables.find((table) => table.name === name);
  const routeLines = (name: string) => {
    if (!inventory) return ['Configured routes; no imported route evidence'];
    const table = routeTable(name);
    if (!table?.routes.length) return ['Unknown / not supplied'];
    return table.routes.map((route) => `${route.destination} → ${route.target} (${route.state})`);
  };
  const hasActivePeerRoute = (name: string, destination: string) =>
    Boolean(peering && routeTable(name)?.routes.some((route) =>
      route.destination === destination && route.target === peering.id && route.state === 'active',
    ));
  const peerRoutesActive = hasActivePeerRoute('ewb-rt-a-private', '10.20.0.0/16')
    && hasActivePeerRoute('ewb-rt-b-private', '10.10.0.0/16');
  const peeringPathActive = peeringActive && peerRoutesActive;
  const peeringPathLabel = peeringActive
    ? peerRoutesActive ? 'Active · routes verified' : 'Active · routes incomplete'
    : peering?.statusCode || (inventory ? 'Unknown / not supplied' : 'Not established');
  const nodeInteraction = (node: NodeInfo) => ({
    role: 'button' as const,
    tabIndex: 0,
    'aria-label': `Show details for ${node.label}`,
    className: 'topology-node',
    onClick: () => setSelected(node),
    onKeyDown: (event: KeyboardEvent<SVGGElement>) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        setSelected(node);
      }
    },
  });

  const nodes: Record<NodeId, NodeInfo> = {
    laptop: {
      id: 'laptop',
      label: 'Student Laptop',
      configured: [{ key: 'Role', value: 'SSH client with .pem key' }, { key: 'SSH config', value: 'ProxyJump via ewb-bastion' }],
      retrieved: [],
    },
    igw: {
      id: 'igw',
      label: 'Internet Gateway (ewb-igw-a)',
      configured: [{ key: 'Attached VPC', value: 'ewb-vpc-a only' }, { key: 'VPC B', value: 'No IGW' }],
      retrieved: igwId ? [{ key: 'IGW ID', value: igwId }, { key: 'State', value: inventory?.internetGateways.find((g) => g.name === 'ewb-igw-a')?.state || '—' }] : [],
    },
    bastion: {
      id: 'bastion',
      label: 'Bastion (ewb-bastion)',
      configured: [
        { key: 'Subnet', value: 'ewb-a-public 10.10.1.0/24' },
        { key: 'Private IP', value: '10.10.1.10' },
        { key: 'Public IP', value: 'Yes (public IPv4)' },
        { key: 'SG', value: 'ewb-sg-bastion (SSH 22 from student IP /32)' },
      ],
      retrieved: bastion ? [{ key: 'Instance ID', value: bastion.id }, { key: 'State', value: displayState(bastion.state) }, { key: 'Private IP', value: displayState(bastion.privateIp) }, { key: 'Public IP', value: displayPublicIp(bastion.publicIp) }] : [],
    },
    appA: {
      id: 'appA',
      label: 'App-A (ewb-app-a)',
      configured: [
        { key: 'Subnet', value: 'ewb-a-private 10.10.2.0/24' },
        { key: 'Private IP', value: '10.10.2.10' },
        { key: 'Public IP', value: 'No' },
        { key: 'SG', value: 'ewb-sg-app-a (SSH from 10.10.1.10, ICMP from 10.20.1.10)' },
      ],
      retrieved: appA ? [{ key: 'Instance ID', value: appA.id }, { key: 'State', value: displayState(appA.state) }, { key: 'Private IP', value: displayState(appA.privateIp) }, { key: 'Public IP', value: displayPublicIp(appA.publicIp) }] : [],
    },
    appB: {
      id: 'appB',
      label: 'App-B (ewb-app-b)',
      configured: [
        { key: 'Subnet', value: 'ewb-b-private 10.20.1.0/24' },
        { key: 'Private IP', value: '10.20.1.10' },
        { key: 'Public IP', value: 'No' },
        { key: 'SG', value: 'ewb-sg-app-b (SSH from 10.10.1.10, ICMP from 10.10.2.10)' },
      ],
      retrieved: appB ? [{ key: 'Instance ID', value: appB.id }, { key: 'State', value: displayState(appB.state) }, { key: 'Private IP', value: displayState(appB.privateIp) }, { key: 'Public IP', value: displayPublicIp(appB.publicIp) }] : [],
    },
    peering: {
      id: 'peering',
      label: 'VPC Peering (ewb-a-b-peer)',
      configured: [
        { key: 'Requester', value: 'ewb-vpc-a (10.10.0.0/16)' },
        { key: 'Accepter', value: 'ewb-vpc-b (10.20.0.0/16)' },
        { key: 'Same account', value: 'Yes' },
        { key: 'Same Region', value: 'Yes (ap-south-1)' },
      ],
      retrieved: peering ? [{ key: 'Peering ID', value: peering.id }, { key: 'Status', value: peering.statusCode }] : [],
    },
    vpcA: {
      id: 'vpcA',
      label: 'VPC A (ewb-vpc-a)',
      configured: [{ key: 'CIDR', value: '10.10.0.0/16' }, { key: 'Has IGW', value: 'Yes' }],
      retrieved: vpcAId ? [{ key: 'VPC ID', value: vpcAId }, { key: 'CIDR', value: displayState(inventory?.vpcs.find((v) => v.name === 'ewb-vpc-a')?.cidr) }, { key: 'State', value: displayState(inventory?.vpcs.find((v) => v.name === 'ewb-vpc-a')?.state) }] : [],
    },
    vpcB: {
      id: 'vpcB',
      label: 'VPC B (ewb-vpc-b)',
      configured: [{ key: 'CIDR', value: '10.20.0.0/16' }, { key: 'Has IGW', value: 'No' }],
      retrieved: vpcBId ? [{ key: 'VPC ID', value: vpcBId }, { key: 'CIDR', value: displayState(inventory?.vpcs.find((v) => v.name === 'ewb-vpc-b')?.cidr) }, { key: 'State', value: displayState(inventory?.vpcs.find((v) => v.name === 'ewb-vpc-b')?.state) }] : [],
    },
  };

  const showPeering = view === 'phase2';
  const peerColor = peeringPathActive ? '#22C55E' : '#94a3b8';
  const peerDash = peeringPathActive ? 'none' : '5 4';
  const peerStrokeWidth = peeringPathActive ? 2.5 : 2;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="inline-flex rounded-lg bg-slate-100 p-1">
          <button
            onClick={() => setView('phase1')}
            aria-pressed={view === 'phase1'}
            className={cn('rounded-md px-4 py-1.5 text-sm font-medium transition-colors', view === 'phase1' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600')}
          >
            Phase 1 – Base
          </button>
          <button
            onClick={() => setView('phase2')}
            aria-pressed={view === 'phase2'}
            className={cn('rounded-md px-4 py-1.5 text-sm font-medium transition-colors', view === 'phase2' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600')}
          >
            Phase 2 – Peered
          </button>
        </div>
        <p className="text-xs text-slate-500">Click any node for details. {inventory ? 'Retrieved data available.' : 'Showing configured values only.'}</p>
      </div>

      <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card className="min-w-0">
          <CardContent className="p-2 sm:p-4">
            <div className="max-w-full overflow-x-auto" role="region" aria-label="Scrollable VPC network topology" tabIndex={0}>
            <svg viewBox="0 0 900 520" className="topology-svg h-auto w-full" style={{ minWidth: 900 }}>
              {/* VPC A boundary */}
              <rect x="180" y="30" width="540" height="460" rx="12" fill="#14213D" fillOpacity="0.04" stroke="#14213D" strokeWidth="2" strokeDasharray="8 4" />
              <text x="200" y="55" fill="#14213D" fontSize="13" fontWeight="700">VPC A (ewb-vpc-a) 10.10.0.0/16</text>

              {/* VPC B boundary */}
              <rect x="740" y="180" width="150" height="240" rx="12" fill="#0B1220" fillOpacity="0.06" stroke="#0B1220" strokeWidth="2" strokeDasharray="8 4" />
              <text x="755" y="205" fill="#0B1220" fontSize="13" fontWeight="700">VPC B (ewb-vpc-b)</text>
              <text x="755" y="220" fill="#0B1220" fontSize="11">10.20.0.0/16</text>

              {/* Subnet labels */}
              <rect x="210" y="100" width="250" height="120" rx="8" fill="#FF9900" fillOpacity="0.06" stroke="#FF9900" strokeWidth="1.5" strokeDasharray="4 2" />
              <text x="222" y="118" fill="#FF9900" fontSize="10" fontWeight="600">ewb-a-public 10.10.1.0/24</text>

              <rect x="210" y="300" width="250" height="120" rx="8" fill="#38BDF8" fillOpacity="0.06" stroke="#38BDF8" strokeWidth="1.5" strokeDasharray="4 2" />
              <text x="222" y="318" fill="#38BDF8" fontSize="10" fontWeight="600">ewb-a-private 10.10.2.0/24</text>

              <rect x="755" y="240" width="125" height="120" rx="8" fill="#38BDF8" fillOpacity="0.06" stroke="#38BDF8" strokeWidth="1.5" strokeDasharray="4 2" />
              <text x="763" y="258" fill="#38BDF8" fontSize="10" fontWeight="600">ewb-b-private</text>
              <text x="763" y="270" fill="#38BDF8" fontSize="9">10.20.1.0/24</text>

              {/* Laptop */}
              <g {...nodeInteraction(nodes.laptop)} style={{ cursor: 'pointer' }}>
                <rect x="20" y="120" width="100" height="60" rx="8" fill="white" stroke="#14213D" strokeWidth="2" />
                <text x="70" y="145" textAnchor="middle" fill="#14213D" fontSize="11" fontWeight="600">Admin</text>
                <text x="70" y="160" textAnchor="middle" fill="#14213D" fontSize="11" fontWeight="600">Laptop</text>
                <text x="70" y="173" textAnchor="middle" fill="#666" fontSize="8">SSH client</text>
              </g>

              {/* IGW */}
              <g {...nodeInteraction(nodes.igw)} style={{ cursor: 'pointer' }}>
                <rect x="150" y="200" width="50" height="50" rx="6" fill="white" stroke="#FF9900" strokeWidth="2" />
                <text x="175" y="222" textAnchor="middle" fill="#FF9900" fontSize="8" fontWeight="700">IGW</text>
                <text x="175" y="235" textAnchor="middle" fill="#666" fontSize="7">ewb-igw-a</text>
              </g>

              {/* Bastion */}
              <g {...nodeInteraction(nodes.bastion)} style={{ cursor: 'pointer' }}>
                <rect x="260" y="130" width="120" height="60" rx="8" fill="white" stroke="#FF9900" strokeWidth="2" />
                <text x="320" y="152" textAnchor="middle" fill="#0B1220" fontSize="11" fontWeight="700">Bastion</text>
                <text x="320" y="167" textAnchor="middle" fill="#666" fontSize="9">10.10.1.10</text>
                <text x="320" y="180" textAnchor="middle" fill="#22C55E" fontSize="8" fontWeight="600">Public IP: Yes</text>
              </g>

              {/* App-A */}
              <g {...nodeInteraction(nodes.appA)} style={{ cursor: 'pointer' }}>
                <rect x="260" y="330" width="120" height="60" rx="8" fill="white" stroke="#38BDF8" strokeWidth="2" />
                <text x="320" y="352" textAnchor="middle" fill="#0B1220" fontSize="11" fontWeight="700">App-A</text>
                <text x="320" y="367" textAnchor="middle" fill="#666" fontSize="9">10.10.2.10</text>
                <text x="320" y="380" textAnchor="middle" fill="#94a3b8" fontSize="8" fontWeight="600">No public IP</text>
              </g>

              {/* App-B */}
              <g {...nodeInteraction(nodes.appB)} style={{ cursor: 'pointer' }}>
                <rect x="770" y="270" width="100" height="60" rx="8" fill="white" stroke="#38BDF8" strokeWidth="2" />
                <text x="820" y="292" textAnchor="middle" fill="#0B1220" fontSize="11" fontWeight="700">App-B</text>
                <text x="820" y="307" textAnchor="middle" fill="#666" fontSize="9">10.20.1.10</text>
                <text x="820" y="320" textAnchor="middle" fill="#94a3b8" fontSize="8" fontWeight="600">No public IP</text>
              </g>

              {/* Peering node */}
              {showPeering && (
                <g {...nodeInteraction(nodes.peering)} style={{ cursor: 'pointer' }}>
                  <rect x="560" y="340" width="130" height="50" rx="8" fill={peeringPathActive ? '#22C55E15' : '#94a3b815'} stroke={peerColor} strokeWidth="2" />
                  <text x="625" y="360" textAnchor="middle" fill={peerColor} fontSize="10" fontWeight="700">Peering</text>
                  <text x="625" y="375" textAnchor="middle" fill={peerColor} fontSize="8">{peeringPathLabel}</text>
                </g>
              )}

              {/* Arrows: Laptop → IGW → Bastion (SSH 22) */}
              <defs>
                <marker id="arrow-orange" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
                  <path d="M0,0 L6,3 L0,6 Z" fill="#FF9900" />
                </marker>
                <marker id="arrow-cyan" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
                  <path d="M0,0 L6,3 L0,6 Z" fill="#38BDF8" />
                </marker>
                <marker id="arrow-green" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
                  <path d="M0,0 L6,3 L0,6 Z" fill="#22C55E" />
                </marker>
                <marker id="arrow-slate" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
                  <path d="M0,0 L6,3 L0,6 Z" fill="#94a3b8" />
                </marker>
              </defs>

              {/* Laptop → IGW */}
              <line x1="120" y1="155" x2="150" y2="215" stroke="#FF9900" strokeWidth="2" markerEnd="url(#arrow-orange)" />
              <text x="125" y="185" fill="#FF9900" fontSize="8" fontWeight="600">SSH 22</text>

              {/* IGW → Bastion */}
              <line x1="200" y1="225" x2="260" y2="165" stroke="#FF9900" strokeWidth="2" markerEnd="url(#arrow-orange)" />

              {/* Bastion → App-A (SSH ProxyJump, dashed) */}
              <line x1="320" y1="190" x2="320" y2="330" stroke="#38BDF8" strokeWidth="2" strokeDasharray="5 3" markerEnd="url(#arrow-cyan)" />
              <text x="328" y="265" fill="#38BDF8" fontSize="8">SSH (ProxyJump)</text>

              {/* App-A ↔ App-B via peering */}
              {showPeering && (
                <>
                  <line x1="380" y1="360" x2="560" y2="365" stroke={peerColor} strokeWidth={peerStrokeWidth} strokeDasharray={peerDash} markerEnd={peeringPathActive ? 'url(#arrow-green)' : 'url(#arrow-slate)'} />
                  <line x1="690" y1="365" x2="770" y2="300" stroke={peerColor} strokeWidth={peerStrokeWidth} strokeDasharray={peerDash} markerEnd={peeringPathActive ? 'url(#arrow-green)' : 'url(#arrow-slate)'} />
                  <text x="430" y="355" fill={peerColor} fontSize="8" fontWeight="600">{peeringPathActive ? 'ICMP/SSH · route verified' : 'ICMP/SSH · route not verified'}</text>
                </>
              )}

              {/* Route table labels */}
              <text x="500" y="125" fill="#475569" fontSize="8">RT: ewb-rt-a-public {routeTable('ewb-rt-a-public')?.id || ''}</text>
              {routeLines('ewb-rt-a-public').slice(0, 3).map((line, index) => (
                <text key={`public-${line}`} x="500" y={138 + index * 12} fill="#64748b" fontSize="7">{line}</text>
              ))}
              <text x="480" y="445" fill="#475569" fontSize="8">RT: ewb-rt-a-private {routeTable('ewb-rt-a-private')?.id || ''}</text>
              {routeLines('ewb-rt-a-private').slice(0, 3).map((line, index) => (
                <text key={`private-a-${line}`} x="480" y={458 + index * 12} fill="#64748b" fontSize="7">{line}</text>
              ))}
              <text x="755" y="375" fill="#475569" fontSize="8">RT: ewb-rt-b-private {routeTable('ewb-rt-b-private')?.id || ''}</text>
              {routeLines('ewb-rt-b-private').slice(0, 3).map((line, index) => (
                <text key={`private-b-${line}`} x="755" y={388 + index * 12} fill="#64748b" fontSize="7">{line}</text>
              ))}

              {/* Info badges */}
              <text x="20" y="250" fill="#FF9900" fontSize="9" fontWeight="600">Only the bastion is</text>
              <text x="20" y="262" fill="#FF9900" fontSize="9" fontWeight="600">publicly reachable</text>
              <text x="245" y="480" fill="#38BDF8" fontSize="9" fontWeight="700">SSH jump path: Admin → ewb-bastion → ewb-app-a → ewb-app-b</text>

              <text x="745" y="445" fill="#94a3b8" fontSize="9" fontWeight="600">No IGW in VPC B</text>
              <text x="745" y="458" fill="#94a3b8" fontSize="8">No NAT Gateway</text>

              {showPeering && (
                <text x="560" y="475" fill="#94a3b8" fontSize="9" fontWeight="600">Peering ≠ VPC B internet access</text>
              )}
            </svg>
            </div>
          </CardContent>
        </Card>

        {/* Side panel */}
        <Card className="h-fit sticky top-0">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Node Details</CardTitle>
              {selected && (
                <button onClick={() => setSelected(null)} className="text-slate-400 hover:text-slate-600" aria-label="Close details">
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </CardHeader>
          <CardContent>
            {!selected ? (
              <p className="text-sm text-slate-400">Click any node in the diagram to see its configured and retrieved details.</p>
            ) : (
              <div className="space-y-3">
                <h4 className="text-sm font-semibold text-slate-900">{selected.label}</h4>
                <div>
                  <Badge variant="info">Configured</Badge>
                  <dl className="mt-2 space-y-1">
                    {selected.configured.map((item) => (
                      <div key={item.key} className="flex justify-between gap-2 text-xs">
                        <dt className="text-slate-500">{item.key}</dt>
                        <dd className="text-slate-700 font-medium text-right">{item.value}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
                {selected.retrieved.length > 0 && (
                  <div>
                    <Badge variant="success">Retrieved from AWS</Badge>
                    <p className="mt-1 text-[10px] text-slate-400">Generated at: {inventory?.generatedAt}</p>
                    <dl className="mt-2 space-y-1">
                      {selected.retrieved.map((item) => (
                        <div key={item.key} className="flex justify-between gap-2 text-xs">
                          <dt className="text-slate-500">{item.key}</dt>
                          <dd className="text-slate-700 font-mono text-right">{item.value}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                )}
                {selected.retrieved.length === 0 && (
                  <p className="text-xs text-slate-400 italic">Evidence pending – capture after deployment.</p>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
