import { useState } from 'react';
import { useApp } from '@/hooks/useApp';
import { PLAN } from '@/config/plan';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Textarea, Label, Input } from '@/components/ui/Input';
import { CodeBlock } from '@/components/ui/CodeBlock';
import { Trash2, AlertTriangle, CheckCircle2, Terminal, DollarSign, Lock } from 'lucide-react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/Dialog';

export function CleanupPage() {
  const { cleanupEvidence, setCleanupEvidence, inventory, settings, logActivity } = useApp();
  const [output, setOutput] = useState(cleanupEvidence?.output || '');
  const [confirmed, setConfirmed] = useState(false);
  const [destroyTyped, setDestroyTyped] = useState('');
  const [showDestroyDialog, setShowDestroyDialog] = useState(false);
  const [destroyConfirmed, setDestroyConfirmed] = useState(false);

  const shellQuote = (value: string) => `'${value.replace(/'/g, "'\\''")}'`;
  const cleanupCommand = `cd ${shellQuote(settings.terraformPath)}
AWS_PROFILE=${shellQuote(settings.profile || 'default')} terraform destroy

# Or use the cleanup script
cd ../scripts
./cleanup.sh

# Verify everything is gone
aws ec2 describe-vpcs --filters "Name=tag:Project,Values=EWB-VPC-Peering" --query "Vpcs" --output text
# Expected: empty output

aws ec2 describe-instances --filters "Name=tag:Project,Values=EWB-VPC-Peering" --query "Reservations[].Instances[].InstanceId" --output text
# Expected: empty output`;

  const destroyUnlocked = destroyTyped.trim() === 'DESTROY' && confirmed && destroyConfirmed;
  const runningInstances = inventory?.instances.filter((instance) => instance.state === 'running').length;
  const activePeerings = inventory?.peering?.statusCode === 'active' ? 1 : 0;
  const unattachedEips = inventory?.elasticIps?.filter((eip) => !eip.associationId).length;

  const saveEvidence = () => {
    if (!output.trim()) {
      toast.error('Paste the cleanup output first');
      return;
    }
    setCleanupEvidence({
      timestamp: new Date().toISOString(),
      output: output.trim(),
      screenshotIds: [],
    });
    toast.success('Cleanup evidence saved');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Cleanup Center</h1>
        <p className="mt-1 text-sm text-slate-500">Destroy all AWS resources to stop charges, then save the output as evidence. This page destroys nothing — run the commands in your terminal.</p>
      </div>

      <Card className="border-red-200 bg-red-50">
        <CardContent className="p-4">
          <div className="flex items-start gap-2">
            <DollarSign className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
            <div className="text-xs text-red-900 space-y-1">
              <p className="font-semibold">Stop the charges</p>
              <p>EC2 instances, EBS volumes, and public IPv4 addresses incur charges as long as they exist. Run cleanup as soon as you finish testing.</p>
              <p>The cleanup destroys everything tagged with Project={PLAN.project.tagValue}. Verify the output shows no remaining resources.</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Zero-Billing Verification Checklist</CardTitle>
          <CardDescription>Import fresh post-destroy state or AWS responses to verify the remaining resources.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-3">
          {[
            { label: 'Running EC2 instances', value: runningInstances, expected: 0 },
            { label: 'Active peering connections', value: inventory ? activePeerings : undefined, expected: 0 },
            { label: 'Unattached Elastic IPs', value: unattachedEips, expected: 0 },
          ].map((item) => (
            <div key={item.label} className="rounded-md border border-slate-200 p-3">
              <p className="text-xs text-slate-500">{item.label}</p>
              <Badge className="mt-2" variant={item.value === undefined ? 'outline' : item.value === item.expected ? 'success' : 'danger'}>
                {item.value === undefined ? 'Unknown — import state' : `${item.value} / expected ${item.expected}`}
              </Badge>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Confirmation gate — type DESTROY */}
      <Card className={destroyUnlocked ? 'border-green-200' : 'border-amber-200'}>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            {destroyUnlocked ? <Lock className="h-5 w-5 text-green-600" /> : <Lock className="h-5 w-5 text-amber-500" />}
            Before you destroy
          </CardTitle>
          <CardDescription>Type DESTROY (all caps) to unlock the cleanup command. The app itself destroys nothing.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <label className="flex items-start gap-3 cursor-pointer">
            <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#FF9900] focus:ring-[#FF9900]" />
            <span className="text-xs text-slate-700">I have saved all test results, screenshots, and inventory data. Destroyed resources cannot be recovered.</span>
          </label>

          <div>
            <Label htmlFor="destroy-input" className="mb-1.5 block">Type DESTROY to unlock the command</Label>
            <Input
              id="destroy-input"
              value={destroyTyped}
              onChange={(e) => setDestroyTyped(e.target.value)}
              placeholder="DESTROY"
              className={`mt-1 font-mono uppercase ${destroyUnlocked ? 'border-green-400 text-green-700' : ''}`}
            />
            {destroyUnlocked && (
              <p className="mt-1.5 text-xs text-green-600 flex items-center gap-1">
                <CheckCircle2 className="h-3.5 w-3.5" /> Unlocked — copy the command below and run it in your terminal.
              </p>
            )}
            {!destroyUnlocked && destroyTyped && (
              <p className="mt-1.5 text-xs text-amber-600">Type DESTROY exactly (all caps) to continue.</p>
            )}
          </div>
          <Button variant="danger" size="sm" disabled={destroyTyped.trim() !== 'DESTROY' || !confirmed || destroyConfirmed} onClick={() => setShowDestroyDialog(true)}>
            Review destroy confirmation
          </Button>
        </CardContent>
      </Card>

      <Dialog open={showDestroyDialog} onOpenChange={setShowDestroyDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm Terraform destroy</DialogTitle>
            <DialogDescription>This reveals a command for you to copy and run locally. The dashboard will not execute it or contact AWS.</DialogDescription>
          </DialogHeader>
          <div className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800">
            Destroy project resources in <code>{settings.terraformPath}</code> using AWS profile <code>{settings.profile || 'default'}</code>. This action is destructive.
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setShowDestroyDialog(false)}>Cancel</Button>
            <Button variant="danger" size="sm" onClick={() => {
              setDestroyConfirmed(true);
              setShowDestroyDialog(false);
              logActivity('Confirmed Terraform destroy workflow', `Command unlocked for ${settings.terraformPath}; execution remains local.`);
              toast.info('Destroy command unlocked — review and execute it in your terminal.');
            }}>I understand — unlock command</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Commands — locked until DESTROY is typed */}
      <Card className={destroyUnlocked ? '' : 'opacity-50 pointer-events-none'}>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Terminal className="h-5 w-5 text-[#FF9900]" /> Cleanup Commands</CardTitle>
          <CardDescription>{destroyUnlocked ? 'Run these in your terminal' : 'Type DESTROY above to unlock'}</CardDescription>
        </CardHeader>
        <CardContent>
          {destroyUnlocked ? (
            <CodeBlock code={cleanupCommand} label="terraform destroy + verification" />
          ) : (
            <div className="rounded-md border border-slate-200 bg-slate-50 p-8 text-center">
              <Lock className="h-8 w-8 text-slate-300 mx-auto mb-2" />
              <p className="text-sm text-slate-400">Command locked. Type DESTROY above to reveal it.</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Evidence capture */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Trash2 className="h-5 w-5 text-slate-600" /> Record Cleanup Evidence</CardTitle>
          <CardDescription>Paste the output of terraform destroy and the verification commands</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label htmlFor="cleanup-output" className="mb-1.5 block">Cleanup terminal output</Label>
            <Textarea
              id="cleanup-output"
              value={output}
              onChange={(e) => setOutput(e.target.value)}
              placeholder="Paste the output of 'terraform destroy' and the verification commands here..."
              className="min-h-[200px] font-mono text-xs"
            />
          </div>
          <div className="flex items-center gap-2">
            <Button variant="primary" size="sm" onClick={saveEvidence} disabled={!output.trim() || !confirmed}>
              <CheckCircle2 className="h-4 w-4" /> Save evidence
            </Button>
            {!confirmed && <span className="text-xs text-amber-600">Confirm the checkbox above first</span>}
          </div>

          {cleanupEvidence && (
            <div className="rounded-md border border-green-200 bg-green-50 p-3">
              <div className="flex items-center gap-2 mb-2">
                <CheckCircle2 className="h-4 w-4 text-green-600" />
                <Badge variant="success">Evidence saved</Badge>
                <span className="text-xs text-slate-500">{new Date(cleanupEvidence.timestamp).toLocaleString()}</span>
              </div>
              <pre className="text-[10px] font-mono text-slate-600 max-h-40 overflow-y-auto whitespace-pre-wrap">{cleanupEvidence.output}</pre>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>What Gets Destroyed</CardTitle></CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="rounded-md border border-slate-200 p-3">
              <p className="font-semibold text-slate-700 mb-1.5">Compute</p>
              <ul className="space-y-1 text-slate-500">
                <li>• 3 EC2 instances (bastion, app-a, app-b)</li>
                <li>• 3 EBS volumes</li>
                <li>• 1 public IPv4 address</li>
              </ul>
            </div>
            <div className="rounded-md border border-slate-200 p-3">
              <p className="font-semibold text-slate-700 mb-1.5">Network</p>
              <ul className="space-y-1 text-slate-500">
                <li>• 2 VPCs</li>
                <li>• 3 subnets</li>
                <li>• 1 Internet Gateway</li>
                <li>• 3 route tables</li>
                <li>• 3 security groups</li>
                <li>• 1 VPC peering connection</li>
              </ul>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="border-amber-200 bg-amber-50">
        <CardContent className="p-4">
          <div className="flex items-start gap-2">
            <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-800 space-y-1">
              <p className="font-semibold">After cleanup</p>
              <p>Check the AWS Billing console to confirm charges stop. Unattached EBS volumes and unassociated Elastic IPs may still incur charges if they were created outside this project.</p>
              <p>Suggestion (do NOT run automatically): <code className="bg-amber-100 px-1 rounded">aws ec2 delete-key-pair --key-name ewb-lab</code> — only if no other project uses it.</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
