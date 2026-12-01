import { useApp } from '@/hooks/useApp';
import { PLAN } from '@/config/plan';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/Tabs';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/Table';
import { Badge } from '@/components/ui/Badge';
import { InventoryImportControl } from '@/components/InventoryImportControl';
import { downloadCsv, downloadJson } from '@/services/inventory';
import { toast } from 'sonner';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/Button';

export function InventoryPage() {
  const { inventory } = useApp();

  const exportCsv = (type: string, rows: Record<string, string | number | null | undefined>[]) => {
    downloadCsv(rows, `${type}-inventory.csv`);
    toast.success(`Exported ${type}.csv`);
  };

  const renderCell = (configured: string, retrieved?: string) => (
    <div className="flex items-center gap-1.5">
      <span>{retrieved || configured}</span>
      {retrieved ? <Badge variant="success" className="text-[9px]">Retrieved</Badge> : <Badge variant="neutral" className="text-[9px]">Configured</Badge>}
    </div>
  );

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Inventory</h1>
        <p className="mt-1 text-sm text-slate-500">Configured resources and retrieved data from AWS. Import an inventory.json to see live IDs and states.</p>
      </div>

      <Card>
        <CardContent className="p-4">
          <InventoryImportControl />
        </CardContent>
      </Card>

      <Tabs defaultValue="vpcs">
        <TabsList className="flex-wrap">
          <TabsTrigger value="vpcs">VPCs</TabsTrigger>
          <TabsTrigger value="subnets">Subnets</TabsTrigger>
          <TabsTrigger value="ec2">EC2</TabsTrigger>
          <TabsTrigger value="routes">Route Tables</TabsTrigger>
          <TabsTrigger value="igws">IGWs</TabsTrigger>
          <TabsTrigger value="sgs">Security Groups</TabsTrigger>
          <TabsTrigger value="peering">Peering</TabsTrigger>
        </TabsList>

        <TabsContent value="vpcs">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>VPCs</CardTitle>
                <Button variant="outline" size="sm" onClick={() => exportCsv('vpcs', PLAN.vpcs.map((v) => ({ Name: v.name, CIDR: v.cidr, Purpose: v.purpose, ID: inventory?.vpcs.find((i) => i.name === v.name)?.id || '—', State: inventory?.vpcs.find((i) => i.name === v.name)?.state || '—' })))}>
                  <Download className="h-3.5 w-3.5" /> CSV
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>ID</TableHead>
                    <TableHead>CIDR</TableHead>
                    <TableHead>Region</TableHead>
                    <TableHead>State</TableHead>
                    <TableHead>Purpose</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {PLAN.vpcs.map((vpc) => {
                    const ret = inventory?.vpcs.find((v) => v.name === vpc.name);
                    return (
                      <TableRow key={vpc.name}>
                        <TableCell>{vpc.name}</TableCell>
                        <TableCell className="font-mono text-xs">{renderCell('—', ret?.id)}</TableCell>
                        <TableCell>{vpc.cidr}</TableCell>
                        <TableCell>{PLAN.region}</TableCell>
                        <TableCell>{renderCell('—', ret?.state)}</TableCell>
                        <TableCell>{vpc.purpose}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="subnets">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>Subnets</CardTitle>
                <Button variant="outline" size="sm" onClick={() => exportCsv('subnets', PLAN.subnets.map((s) => ({ Name: s.name, VPC: s.vpcName, CIDR: s.cidr, AZ: s.az, MapPublicIP: String(s.mapPublicIpOnLaunch), ID: inventory?.subnets.find((i) => i.name === s.name)?.id || '—' })))}>
                  <Download className="h-3.5 w-3.5" /> CSV
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>ID</TableHead>
                    <TableHead>VPC</TableHead>
                    <TableHead>CIDR</TableHead>
                    <TableHead>AZ</TableHead>
                    <TableHead>Map Public IP</TableHead>
                    <TableHead>Purpose</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {PLAN.subnets.map((s) => {
                    const ret = inventory?.subnets.find((i) => i.name === s.name);
                    return (
                      <TableRow key={s.name}>
                        <TableCell>{s.name}</TableCell>
                        <TableCell className="font-mono text-xs">{renderCell('—', ret?.id)}</TableCell>
                        <TableCell>{s.vpcName}</TableCell>
                        <TableCell>{s.cidr}</TableCell>
                        <TableCell>{s.az}</TableCell>
                        <TableCell>{s.mapPublicIpOnLaunch ? 'Yes' : 'No'}</TableCell>
                        <TableCell>{s.purpose}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="ec2">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>EC2 Instances</CardTitle>
                <Button variant="outline" size="sm" onClick={() => exportCsv('ec2', PLAN.instances.map((i) => ({ Name: i.name, PrivateIP: i.privateIp, PublicIP: i.publicIp ? 'Yes' : 'No', Type: i.instanceType, ID: inventory?.instances.find((inv) => inv.name === i.name)?.id || '—', State: inventory?.instances.find((inv) => inv.name === i.name)?.state || '—' })))}>
                  <Download className="h-3.5 w-3.5" /> CSV
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>ID</TableHead>
                    <TableHead>Private IP</TableHead>
                    <TableHead>Public IP</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>State</TableHead>
                    <TableHead>Purpose</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {PLAN.instances.map((inst) => {
                    const ret = inventory?.instances.find((i) => i.name === inst.name);
                    return (
                      <TableRow key={inst.name}>
                        <TableCell>{inst.name}</TableCell>
                        <TableCell className="font-mono text-xs">{renderCell('—', ret?.id)}</TableCell>
                        <TableCell className="font-mono text-xs">{inst.privateIp}</TableCell>
                        <TableCell className="font-mono text-xs">{ret ? (ret.publicIp || 'none') : (inst.publicIp ? 'Yes (after deploy)' : 'No')}</TableCell>
                        <TableCell>{inst.instanceType}</TableCell>
                        <TableCell>{renderCell('—', ret?.state)}</TableCell>
                        <TableCell>{inst.purpose}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="routes">
          <Card>
            <CardHeader><CardTitle>Route Tables</CardTitle></CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>ID</TableHead>
                    <TableHead>VPC</TableHead>
                    <TableHead>Subnet</TableHead>
                    <TableHead>Routes</TableHead>
                    <TableHead>Purpose</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {PLAN.routeTables.map((rt) => {
                    const ret = inventory?.routeTables.find((r) => r.name === rt.name);
                    return (
                      <TableRow key={rt.name}>
                        <TableCell>{rt.name}</TableCell>
                        <TableCell className="font-mono text-xs">{renderCell('—', ret?.id)}</TableCell>
                        <TableCell>{rt.vpcName}</TableCell>
                        <TableCell>{rt.associatedSubnet}</TableCell>
                        <TableCell className="text-xs">
                          {rt.routes.map((r) => (
                            <div key={r.destination}>{r.destination} → {r.target} <Badge variant={r.phase === 1 ? 'neutral' : 'info'} className="text-[9px]">P{r.phase}</Badge></div>
                          ))}
                        </TableCell>
                        <TableCell>{rt.purpose}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="igws">
          <Card>
            <CardHeader><CardTitle>Internet Gateways</CardTitle></CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>ID</TableHead>
                    <TableHead>Attached VPC</TableHead>
                    <TableHead>State</TableHead>
                    <TableHead>Purpose</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {PLAN.internetGateways.map((igw) => {
                    const ret = inventory?.internetGateways.find((i) => i.name === igw.name);
                    return (
                      <TableRow key={igw.name}>
                        <TableCell>{igw.name}</TableCell>
                        <TableCell className="font-mono text-xs">{renderCell('—', ret?.id)}</TableCell>
                        <TableCell>{igw.vpcName}</TableCell>
                        <TableCell>{renderCell('—', ret?.state)}</TableCell>
                        <TableCell>{igw.purpose}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="sgs">
          <Card>
            <CardHeader><CardTitle>Security Groups</CardTitle></CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>ID</TableHead>
                    <TableHead>VPC</TableHead>
                    <TableHead>Attached Instance</TableHead>
                    <TableHead>Rules (Inbound)</TableHead>
                    <TableHead>Purpose</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {PLAN.securityGroups.map((sg) => {
                    const ret = inventory?.securityGroups.find((s) => s.name === sg.name);
                    return (
                      <TableRow key={sg.name}>
                        <TableCell>{sg.name}</TableCell>
                        <TableCell className="font-mono text-xs">{renderCell('—', ret?.id)}</TableCell>
                        <TableCell>{sg.vpcName}</TableCell>
                        <TableCell>{sg.attachedInstance}</TableCell>
                        <TableCell className="text-xs">
                          {sg.rules.filter((r) => r.direction === 'inbound').map((r) => (
                            <div key={r.description}>{r.protocol.toUpperCase()} {r.fromPort} from {r.source}</div>
                          ))}
                        </TableCell>
                        <TableCell>{sg.purpose}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="peering">
          <Card>
            <CardHeader><CardTitle>VPC Peering Connection</CardTitle></CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>ID</TableHead>
                    <TableHead>Requester</TableHead>
                    <TableHead>Accepter</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Same Account/Region</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow>
                    <TableCell>{PLAN.peering.name}</TableCell>
                    <TableCell className="font-mono text-xs">{renderCell('—', inventory?.peering?.id)}</TableCell>
                    <TableCell>{PLAN.peering.requester} ({PLAN.peering.requesterCidr})</TableCell>
                    <TableCell>{PLAN.peering.accepter} ({PLAN.peering.accepterCidr})</TableCell>
                    <TableCell>{renderCell('—', inventory?.peering?.statusCode)}</TableCell>
                    <TableCell>Yes / Yes</TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
