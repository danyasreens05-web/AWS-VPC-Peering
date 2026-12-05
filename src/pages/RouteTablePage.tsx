import { PLAN } from '@/config/plan';
import { useApp } from '@/hooks/useApp';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';

export function RouteTablePage() {
  const { inventory } = useApp();

  const getRetRouteTable = (name: string) => inventory?.routeTables.find((r) => r.name === name);
  const getRetSubnetId = (name: string) => inventory?.subnets.find((s) => s.name === name)?.id;
  const privateA = getRetRouteTable('ewb-rt-a-private');
  const privateB = getRetRouteTable('ewb-rt-b-private');
  const validPeerRoute = (table: typeof privateA, cidr: string) => Boolean(table?.routes.some((route) =>
    route.destination === cidr && route.state === 'active' && (route.target === inventory?.peering?.id || route.target === PLAN.peering.name)
  ));
  const asymmetric = inventory ? validPeerRoute(privateA, '10.20.0.0/16') !== validPeerRoute(privateB, '10.10.0.0/16') : false;
  const bDefaultInternetRoute = getRetRouteTable('ewb-rt-b-private')?.routes.find((route) =>
    route.destination === '0.0.0.0/0' && /^(igw-|nat-|ewb-igw|ewb-nat)/i.test(route.target)
  );

  const routeTypeColor = (target: string) => {
    if (target === 'local') return 'neutral';
    if (target.includes('igw')) return 'info';
    if (target.includes('peer') || target.startsWith('pcx-')) return 'success';
    return 'default';
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Route Table Manager</h1>
        <p className="mt-1 text-sm text-slate-500">Route tables, their subnet associations, and the return-route concept.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Badge variant={!inventory ? 'outline' : asymmetric ? 'danger' : validPeerRoute(privateA, '10.20.0.0/16') && validPeerRoute(privateB, '10.10.0.0/16') ? 'success' : 'warning'}>
            {!inventory ? 'Peering routes: unknown' : asymmetric ? 'Asymmetric routing detected' : validPeerRoute(privateA, '10.20.0.0/16') && validPeerRoute(privateB, '10.10.0.0/16') ? 'Symmetric private routes' : 'Private peer route missing'}
          </Badge>
          <Badge variant={!inventory ? 'outline' : bDefaultInternetRoute ? 'danger' : inventory.natGateways === undefined ? 'warning' : 'success'}>
            {!inventory ? 'Air-Gap: unknown' : bDefaultInternetRoute ? `Air-Gap failed: ${bDefaultInternetRoute.target}` : inventory.natGateways === undefined ? 'Air-Gap partial: NAT inventory unavailable' : 'Air-Gap verified: no default IGW/NAT route'}
          </Badge>
        </div>
      </div>

      {/* Legend */}
      <Card>
        <CardContent className="p-4">
          <h3 className="text-sm font-semibold text-slate-900 mb-2">Legend</h3>
          <div className="flex flex-wrap gap-3 text-xs">
            <Badge variant="neutral">local</Badge>
            <span className="text-slate-500">Local VPC routing (automatic)</span>
            <Badge variant="info">IGW</Badge>
            <span className="text-slate-500">Internet gateway route (0.0.0.0/0)</span>
            <Badge variant="success">Peering</Badge>
            <span className="text-slate-500">VPC peering route (cross-VPC)</span>
          </div>
        </CardContent>
      </Card>

      {/* Return route concept */}
      <Card className="border-[#38BDF8]/30 bg-cyan-50">
        <CardContent className="p-4">
          <h3 className="text-sm font-semibold text-cyan-900 mb-1">The Return Route Concept</h3>
          <p className="text-xs text-cyan-800">
            When App-A pings App-B, the ICMP request travels through the peering to VPC B. But the reply must come back.
            Without a route in VPC B's route table pointing 10.10.0.0/16 back through the peering connection, the reply
            has no path home and the ping fails – even though the peering is Active. Both sides need routes. This is
            the single most common cause of "peering is active but ping doesn't work."
          </p>
        </CardContent>
      </Card>

      {/* Route table cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {PLAN.routeTables.map((rt) => {
          const ret = getRetRouteTable(rt.name);
          const subnetId = getRetSubnetId(rt.associatedSubnet);
          const associated = ret?.associatedSubnetIds.includes(subnetId || '') ?? false;
          const peerRouteMissing = inventory && !ret?.routes.some((r) => r.target === inventory.peering?.id || r.target === PLAN.peering.name);

          return (
            <Card key={rt.name} className={peerRouteMissing ? 'border-red-300' : ''}>
              <CardHeader>
                <CardTitle>{rt.name}</CardTitle>
                <CardDescription>{rt.purpose}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">VPC</span>
                    <span className="font-medium">{rt.vpcName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Subnet</span>
                    <span className="font-medium">{rt.associatedSubnet}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Associated (retrieved)</span>
                    {inventory ? (
                      <Badge variant={associated ? 'success' : 'danger'} className="text-[9px]">{associated ? 'Yes' : 'No'}</Badge>
                    ) : (
                      <Badge variant="outline" className="text-[9px]">Unknown</Badge>
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-700">Routes</p>
                  {(ret?.routes.length ? ret.routes : rt.routes).map((route) => {
                    const configuredRoute = rt.routes.find((configured) => configured.destination === route.destination);
                    const retRoute = ret?.routes.find((r) => r.destination === route.destination);
                    const isActive = retRoute?.state === 'active';
                    const isMissing = inventory && configuredRoute?.phase === 2 && !retRoute;
                    return (
                      <div key={route.destination} className={`rounded-md border p-2 text-xs ${isMissing ? 'border-red-300 bg-red-50' : 'border-slate-200'}`}>
                        <div className="flex items-center justify-between">
                          <span className="font-mono">{route.destination}</span>
                          <Badge variant={routeTypeColor(retRoute?.target || route.target)} className="text-[9px]">{retRoute?.target || route.target}</Badge>
                        </div>
                        {configuredRoute?.explanation && <p className="mt-1 text-slate-500">{configuredRoute.explanation}</p>}
                        <div className="mt-1 flex items-center gap-2">
                          {configuredRoute && <Badge variant={configuredRoute.phase === 1 ? 'neutral' : 'info'} className="text-[9px]">Phase {configuredRoute.phase}</Badge>}
                          {inventory && retRoute && (
                            <Badge variant={isActive ? 'success' : 'danger'} className="text-[9px]">State: {retRoute.state}</Badge>
                          )}
                          {isMissing && <Badge variant="danger" className="text-[9px]">MISSING – add this route</Badge>}
                          {!inventory && <Badge variant="outline" className="text-[9px]">Pending</Badge>}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <p className="text-[11px] text-slate-400 italic">
                  {inventory
                    ? `ID: ${ret?.id || '—'}`
                    : 'Evidence pending – capture after deployment.'}
                </p>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
