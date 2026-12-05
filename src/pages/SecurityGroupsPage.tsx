import { PLAN } from '@/config/plan';
import { useApp } from '@/hooks/useApp';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Shield, ShieldAlert, Info } from 'lucide-react';
import { validateInventory, getSecuritySummary } from '@/utils/validate';

export function SecurityGroupsPage() {
  const { inventory, settings, logActivity, misconfiguration, setMisconfiguration } = useApp();
  const checks = validateInventory(inventory, settings.adminCidr);
  const summary = getSecuritySummary(checks);

  const isDangerous = (source: string) => source === '0.0.0.0/0' || source === '::/0';

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Security Groups</h1>
        <p className="mt-1 text-sm text-slate-500">Inbound rules, sources, and the difference between ports and source IP restrictions.</p>
      </div>

      {/* Port vs Source note */}
      <Card className="border-[#38BDF8]/30 bg-cyan-50">
        <CardContent className="p-4">
          <div className="flex items-start gap-2">
            <Info className="h-5 w-5 text-cyan-600 shrink-0 mt-0.5" />
            <div className="text-xs text-cyan-900">
              <p className="font-semibold">Port vs Source are different fields</p>
              <p className="mt-1">Port 22 (SSH) defines which service can be reached. Source defines which IP can reach it. Opening port 22 to 0.0.0.0/0 means anyone on the internet can attempt SSH – never do this. Restrict the source to your IP /32 instead.</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <CardTitle>12 Automated Security Validation Checks</CardTitle>
            <div className="flex gap-2">
              <Badge variant="success">{summary.pass} PASS</Badge>
              <Badge variant="danger">{summary.fail} FAIL</Badge>
              <Badge variant="outline">{summary.unknown} UNKNOWN</Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-2">
          {checks.map((check) => (
            <div key={check.id} className="flex items-start justify-between gap-3 rounded-md border border-slate-200 p-3">
              <div>
                <p className="text-xs font-semibold text-slate-800">{check.name}</p>
                <p className="mt-1 text-[11px] text-slate-500">{check.explanation}</p>
              </div>
              <Badge variant={check.result === 'pass' ? 'success' : check.result === 'fail' ? 'danger' : 'outline'}>
                {check.result.toUpperCase()}
              </Badge>
            </div>
          ))}
          {inventory && (
            <Button className="mt-2" variant="outline" size="sm" onClick={() => logActivity('Security checks executed', `${summary.pass} passed, ${summary.fail} failed, ${summary.unknown} unknown.`)}>
              Re-run checks & record activity
            </Button>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div>
            <p className="text-sm font-semibold text-slate-800">Simulate Misconfiguration</p>
            <p className="mt-1 text-xs text-slate-500">Apply a reversible state overlay to verify that checks and other views react.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant={misconfiguration === 'none' ? 'secondary' : 'outline'} onClick={() => setMisconfiguration('none')}>Off</Button>
            <Button size="sm" variant={misconfiguration === 'missing-return-route' ? 'warning' : 'outline'} onClick={() => setMisconfiguration(misconfiguration === 'missing-return-route' ? 'none' : 'missing-return-route')}>Missing b-private return route</Button>
            <Button size="sm" variant={misconfiguration === 'open-bastion-ssh' ? 'danger' : 'outline'} onClick={() => setMisconfiguration(misconfiguration === 'open-bastion-ssh' ? 'none' : 'open-bastion-ssh')}>Open bastion SSH</Button>
          </div>
        </CardContent>
      </Card>

      {/* SG cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {PLAN.securityGroups.map((sg) => {
          const ret = inventory?.securityGroups.find((s) => s.name === sg.name);
          const rules = ret?.rules ?? sg.rules;
          const hasDangerous = rules.some((r) => r.direction === 'inbound' && isDangerous(r.source));

          return (
            <Card key={sg.name} className={hasDangerous ? 'border-red-300' : ''}>
              <CardHeader>
                <div className="flex items-center gap-2">
                  {hasDangerous ? <ShieldAlert className="h-5 w-5 text-red-500" /> : <Shield className="h-5 w-5 text-green-500" />}
                  <div>
                    <CardTitle>{sg.name}</CardTitle>
                    <CardDescription>{sg.purpose}</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="text-xs space-y-1">
                  <div className="flex justify-between"><span className="text-slate-500">VPC</span><span className="font-medium">{sg.vpcName}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Instance</span><span className="font-medium">{sg.attachedInstance}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">ID (retrieved)</span><span className="font-mono">{ret?.id || '—'}</span></div>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-700">Inbound Rules</p>
                  {rules.filter((r) => r.direction === 'inbound').map((rule, idx) => {
                    const dangerous = isDangerous(rule.source);
                    return (
                      <div key={idx} className={`rounded-md border p-2 text-xs ${dangerous ? 'border-red-300 bg-red-50' : 'border-slate-200'}`}>
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-semibold">{rule.protocol.toUpperCase()}</span>
                            <span>{rule.protocol === 'icmp' ? `type ${rule.fromPort} code ${rule.toPort}` : `${rule.fromPort}-${rule.toPort}`}</span>
                          </div>
                          {dangerous && <Badge variant="danger" className="text-[9px]">DANGEROUS</Badge>}
                        </div>
                        <div className="mt-1 flex items-center justify-between">
                          <span className="text-slate-500">Source: </span>
                          <span className="font-mono text-slate-700">{rule.source}</span>
                        </div>
                        <p className="mt-1 text-slate-500">{rule.description}</p>
                      </div>
                    );
                  })}
                </div>
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-700">Outbound Rules</p>
                  {rules.filter((rule) => rule.direction === 'outbound').length ? rules.filter((rule) => rule.direction === 'outbound').map((rule, idx) => (
                    <div key={`${rule.source}-${idx}`} className="rounded-md border border-slate-200 p-2 text-xs">
                      <span className="font-mono font-semibold">{rule.protocol.toUpperCase()}</span>
                      <span className="ml-2">{rule.fromPort}-{rule.toPort} → {rule.source || 'all destinations'}</span>
                    </div>
                  )) : <p className="text-[11px] text-slate-400">No outbound rules retrieved.</p>}
                </div>

                <div className="rounded-md bg-slate-50 p-2 text-[11px] text-slate-500">
                  <p className="font-medium text-slate-600">Explanation</p>
                  <p className="mt-0.5">
                    {sg.name === 'ewb-sg-bastion' && 'SSH is restricted to the student public IPv4 /32. Never open SSH to 0.0.0.0/0.'}
                    {sg.name === 'ewb-sg-app-a' && 'SSH only from the bastion (10.10.1.10). ICMP Echo from App-B for the reverse ping test. No public access.'}
                    {sg.name === 'ewb-sg-app-b' && 'SSH only from the bastion (10.10.1.10). ICMP Echo from App-A for the forward ping test. No public access.'}
                  </p>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card className="border-amber-200 bg-amber-50">
        <CardContent className="p-4">
          <div className="flex items-start gap-2">
            <ShieldAlert className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
            <p className="text-xs text-amber-800">
              Never open SSH (port 22) or ICMP to 0.0.0.0/0 as a fix. Always restrict to specific /32 source IPs. If SSH times out, check your current public IP first (it may have changed) and update the SG.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
