import { useApp } from '@/hooks/useApp';
import { Card, CardContent } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { PLAN } from '@/config/plan';
import { deriveDeployStatus, validateInventory, getSecuritySummary, getConnectivityStatus } from '@/utils/validate';
import { StatusBadge } from '@/components/ui/Badge';
import { CheckCircle2, Circle, Cloud, Server, Network, Shield, Activity, AlertTriangle, Link2, FileWarning } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { getDeploymentPhase } from '@/utils/deployment';

export function OverviewPage() {
  const { inventory, completedSteps, activities, tests, settings, loadSampleTerraformState, clearDashboardState } = useApp();

  const deployStatus = deriveDeployStatus(inventory);
  const checks = validateInventory(inventory, settings.adminCidr);
  const securitySummary = getSecuritySummary(checks);
  const testList = Object.values(tests);
  const connectivity = getConnectivityStatus(testList);

  const completedCount = Object.values(completedSteps).filter(Boolean).length;
  const totalSteps = PLAN.deploymentSteps.length;
  const phase = getDeploymentPhase(completedSteps);

  const retrievedVpcCount = inventory?.vpcs.length ?? 0;
  const retrievedEc2Count = inventory?.instances.length ?? 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Project Overview</h1>
        <p className="mt-1 text-sm text-slate-500">{PLAN.project.fullTitle}</p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Badge variant="info">Region: {settings.region} ({PLAN.regionName})</Badge>
          <Badge variant="neutral">Phase: {phase}</Badge>
          <StatusBadge status={deployStatus} />
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" variant="primary" onClick={loadSampleTerraformState}>Load Sample terraform.tfstate (Peering Active)</Button>
          <Button size="sm" variant="outline" onClick={clearDashboardState}>Reset / Clear State</Button>
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-500">VPCs</p>
                <p className="text-2xl font-bold text-slate-900">{inventory ? retrievedVpcCount : '—'} <span className="text-sm font-normal text-slate-400">retrieved</span></p>
                <p className="text-xs text-slate-400 mt-0.5">{inventory ? `${retrievedVpcCount} of ${PLAN.vpcs.length} expected` : 'No state imported'}</p>
              </div>
              <Network className="h-8 w-8 text-[#14213D]" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-500">EC2 Instances</p>
                <p className="text-2xl font-bold text-slate-900">{inventory ? retrievedEc2Count : '—'} <span className="text-sm font-normal text-slate-400">retrieved</span></p>
                <p className="text-xs text-slate-400 mt-0.5">{inventory ? `${retrievedEc2Count} of ${PLAN.instances.length} expected` : 'No state imported'}</p>
              </div>
              <Server className="h-8 w-8 text-[#FF9900]" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-500">Peering Status</p>
                <div className="mt-1"><Badge variant={inventory?.peering?.statusCode === 'active' ? 'success' : inventory?.peering ? 'warning' : 'outline'}>{inventory?.peering ? `${inventory.peering.statusCode === 'active' ? 'Active' : inventory.peering.statusCode} · ${inventory.peering.id.slice(0, 8)}…` : 'Not imported'}</Badge></div>
                <p className="text-xs text-slate-400 mt-0.5">{inventory?.peering?.id || 'No peering ID retrieved'}</p>
              </div>
              <Link2 className="h-8 w-8 text-[#38BDF8]" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-500">Connectivity</p>
                <p className="text-lg font-bold text-slate-900">{connectivity.label}</p>
                <p className="text-xs text-slate-400 mt-0.5">{connectivity.explanation}</p>
              </div>
              <Activity className="h-8 w-8 text-[#22C55E]" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Security status */}
      <Card>
        <CardContent className="p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-slate-700" />
              <h3 className="text-sm font-semibold text-slate-900">Security Validation</h3>
            </div>
            <div className="flex gap-2">
              <Badge variant="success">{securitySummary.pass} pass</Badge>
              <Badge variant="danger">{securitySummary.fail} fail</Badge>
              <Badge variant="outline">{securitySummary.unknown} unknown</Badge>
            </div>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            {inventory ? `Last validation: ${new Date(inventory.generatedAt).toLocaleString()}` : 'No inventory imported – all checks are UNKNOWN.'}
          </p>
        </CardContent>
      </Card>

      {/* Deployment progress */}
      <Card>
        <CardContent className="p-4">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-slate-900">Deployment Progress</h3>
            <Badge variant="info">{completedCount}/{totalSteps} steps marked done</Badge>
          </div>
          <div className="flex flex-wrap gap-2">
            {PLAN.deploymentSteps.map((step) => {
              const done = completedSteps[step.id];
              return (
                <Link
                  key={step.id}
                  to="/deployment"
                  className="flex items-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs hover:border-[#FF9900] transition-colors"
                >
                  {done ? <CheckCircle2 className="h-3.5 w-3.5 text-green-500" /> : <Circle className="h-3.5 w-3.5 text-slate-300" />}
                  <span className={done ? 'text-slate-700 font-medium' : 'text-slate-400'}>{step.id}. {step.name}</span>
                </Link>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Infrastructure summary */}
        <Card>
          <CardContent className="p-4">
            <h3 className="text-sm font-semibold text-slate-900 mb-3">Infrastructure Summary</h3>
            <dl className="space-y-2 text-xs">
              <div className="flex justify-between"><dt className="text-slate-500">VPC A</dt><dd className="text-slate-700 font-medium">ewb-vpc-a · 10.10.0.0/16</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">VPC B</dt><dd className="text-slate-700 font-medium">ewb-vpc-b · 10.20.0.0/16</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Internet Gateway</dt><dd className="text-slate-700 font-medium">ewb-igw-a (VPC A only)</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">NAT Gateway</dt><dd className="text-slate-700 font-medium">None</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Bastion</dt><dd className="text-slate-700 font-medium">ewb-bastion · 10.10.1.10 (public)</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">App-A</dt><dd className="text-slate-700 font-medium">ewb-app-a · 10.10.2.10 (private)</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">App-B</dt><dd className="text-slate-700 font-medium">ewb-app-b · 10.20.1.10 (private)</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Peering</dt><dd className="text-slate-700 font-medium">ewb-a-b-peer (same account/region)</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Route tables</dt><dd className="text-slate-700 font-medium">3 (a-public, a-private, b-private)</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Security groups</dt><dd className="text-slate-700 font-medium">3 (bastion, app-a, app-b)</dd></div>
            </dl>
          </CardContent>
        </Card>

        {/* Recent activities */}
        <Card>
          <CardContent className="p-4">
            <h3 className="text-sm font-semibold text-slate-900 mb-3">Recent Activities</h3>
            {activities.length === 0 ? (
              <p className="text-xs text-slate-400">No actions recorded yet. Import inventory or save evidence to see activity here.</p>
            ) : (
              <ul className="space-y-2 max-h-64 overflow-y-auto">
                {activities.slice(0, 10).map((a) => (
                  <li key={a.id} className="text-xs">
                    <span className="text-slate-400">{new Date(a.timestamp).toLocaleString()}</span>
                    <span className="text-slate-700 font-medium ml-2">{a.action}</span>
                    <p className="text-slate-500 ml-1">{a.detail}</p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Quick links */}
      <Card>
        <CardContent className="p-4">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">Quick Links</h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
            <Link to="/architecture" className="rounded-md border border-slate-200 p-3 text-xs hover:border-[#FF9900] transition-colors">
              <Network className="h-5 w-5 text-[#14213D] mb-1" />
              <p className="font-medium text-slate-700">Architecture</p>
            </Link>
            <Link to="/deployment" className="rounded-md border border-slate-200 p-3 text-xs hover:border-[#FF9900] transition-colors">
              <Cloud className="h-5 w-5 text-[#FF9900] mb-1" />
              <p className="font-medium text-slate-700">Deploy</p>
            </Link>
            <Link to="/testing" className="rounded-md border border-slate-200 p-3 text-xs hover:border-[#FF9900] transition-colors">
              <Activity className="h-5 w-5 text-[#22C55E] mb-1" />
              <p className="font-medium text-slate-700">Testing Lab</p>
            </Link>
            <Link to="/troubleshooting" className="rounded-md border border-slate-200 p-3 text-xs hover:border-[#FF9900] transition-colors">
              <AlertTriangle className="h-5 w-5 text-amber-500 mb-1" />
              <p className="font-medium text-slate-700">Troubleshoot</p>
            </Link>
            <Link to="/documentation" className="rounded-md border border-slate-200 p-3 text-xs hover:border-[#FF9900] transition-colors">
              <FileWarning className="h-5 w-5 text-[#38BDF8] mb-1" />
              <p className="font-medium text-slate-700">Report</p>
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
