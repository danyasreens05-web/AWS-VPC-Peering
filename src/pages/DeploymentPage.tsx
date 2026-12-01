import { useState } from 'react';
import { PLAN } from '@/config/plan';
import { useApp } from '@/hooks/useApp';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/Card';
import { CodeBlock } from '@/components/ui/CodeBlock';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input, Label } from '@/components/ui/Input';
import { CheckCircle2, Circle, Terminal, KeyRound, AlertTriangle, FileText } from 'lucide-react';
import { toast } from 'sonner';

export function DeploymentPage() {
  const { completedSteps, toggleStep } = useApp();
  const [bastionIp, setBastionIp] = useState('');

  const allScripts = `cd infrastructure/scripts
./check-prerequisites.sh
./deploy-base.sh
./enable-peering.sh
./validate-network.sh
./collect-inventory.sh
./test-connectivity.sh
./controlled-failure.sh
./cleanup.sh`;

  const tfvars = `region = "ap-south-1"
project_tag = "EWB-VPC-Peering"
student_name = "<your-name>"

# Key pair – create ewb-lab.pem before deploying
key_name = "ewb-lab"

# Your public IP for the bastion SG (find with: curl ifconfig.me)
student_public_ip = "<your-public-ip>"

# Instance type – t3.micro is free-tier eligible
instance_type = "t3.micro"`;

  const generateSshConfig = () => {
    if (!bastionIp.trim()) {
      toast.error('Enter the bastion public IP first');
      return;
    }
    return `Host ewb-bastion
    HostName ${bastionIp.trim()}
    User ec2-user
    IdentityFile ~/.ssh/ewb-lab.pem
    IdentitiesOnly yes

Host ewb-app-a
    HostName 10.10.2.10
    User ec2-user
    IdentityFile ~/.ssh/ewb-lab.pem
    IdentitiesOnly yes
    ProxyJump ewb-bastion

Host ewb-app-b
    HostName 10.20.1.10
    User ec2-user
    IdentityFile ~/.ssh/ewb-lab.pem
    IdentitiesOnly yes
    ProxyJump ewb-bastion`;
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Deployment Center</h1>
        <p className="mt-1 text-sm text-slate-500">10-step guided deployment. Copy-paste terminal commands on your laptop. Mark each step done as you complete it.</p>
      </div>

      <Card className="border-amber-200 bg-amber-50">
        <CardContent className="p-4">
          <div className="flex items-start gap-2">
            <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-800 space-y-1">
              <p className="font-semibold">Before you begin</p>
              <p>This app does NOT deploy anything. Run the commands below in your own terminal where Terraform and AWS CLI are installed.</p>
              <p>Never upload your .pem key or AWS credentials anywhere in this app.</p>
              <p>EC2, EBS and public IPv4 addresses can incur charges. Run cleanup when finished.</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Quick reference */}
      <Card>
        <CardHeader><CardTitle>All Scripts (quick reference)</CardTitle><CardDescription>Run from the infrastructure/scripts directory</CardDescription></CardHeader>
        <CardContent>
          <CodeBlock code={allScripts} label="All scripts" />
        </CardContent>
      </Card>

      {/* terraform.tfvars */}
      <Card>
        <CardHeader><CardTitle>terraform.tfvars example</CardTitle><CardDescription>Edit values before running deploy-base.sh</CardDescription></CardHeader>
        <CardContent>
          <CodeBlock code={tfvars} label="terraform.tfvars" />
        </CardContent>
      </Card>

      {/* SSH config generator */}
      <Card>
        <CardHeader>
          <CardTitle>SSH Config Generator</CardTitle>
          <CardDescription>Enter the bastion public IP after Step 4 to generate your ~/.ssh/config</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-end gap-3">
            <div className="flex-1">
              <Label htmlFor="bastion-ip">Bastion Public IPv4</Label>
              <Input id="bastion-ip" value={bastionIp} onChange={(e) => setBastionIp(e.target.value)} placeholder="e.g. 13.232.xx.xx" className="mt-1 font-mono" />
            </div>
          </div>
          {bastionIp && generateSshConfig() && (
            <>
              <CodeBlock code={generateSshConfig()!} label="~/.ssh/config" />
              <div className="space-y-2 text-xs text-slate-600">
                <p className="flex items-center gap-1.5"><KeyRound className="h-3.5 w-3.5" /> Run <code className="bg-slate-100 px-1 rounded">chmod 400 ~/.ssh/ewb-lab.pem</code> or SSH will reject the key.</p>
                <p>Works on WSL, macOS, and Linux. On Windows, use the same file at <code className="bg-slate-100 px-1 rounded">%USERPROFILE%\.ssh\config</code>.</p>
                <p className="text-amber-700">Never upload the .pem file anywhere. Keep it local only.</p>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* 10 steps */}
      <div className="space-y-3">
        <h2 className="text-lg font-bold text-slate-900">10-Step Deployment</h2>
        {PLAN.deploymentSteps.map((step) => {
          const done = completedSteps[step.id];
          return (
            <Card key={step.id}>
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div className="flex items-start gap-3">
                    <button
                      onClick={() => toggleStep(step.id)}
                      className="mt-0.5 shrink-0"
                      aria-label={done ? 'Mark as not done' : 'Mark as done'}
                    >
                      {done ? <CheckCircle2 className="h-5 w-5 text-green-500" /> : <Circle className="h-5 w-5 text-slate-300" />}
                    </button>
                    <div>
                      <CardTitle className="flex items-center gap-2">
                        Step {step.id}: {step.name}
                        {done && <Badge variant="success" className="text-[9px]">Done</Badge>}
                      </CardTitle>
                      <CardDescription className="mt-1">{step.description}</CardDescription>
                    </div>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                {step.script && (
                  <div>
                    <p className="text-xs font-semibold text-slate-700 mb-1.5 flex items-center gap-1.5"><Terminal className="h-3.5 w-3.5" /> Command</p>
                    <CodeBlock code={`cd infrastructure/scripts\n./${step.script}`} label={`./${step.script}`} />
                  </div>
                )}
                {!step.script && step.id === 2 && (
                  <div>
                    <p className="text-xs font-semibold text-slate-700 mb-1.5 flex items-center gap-1.5"><Terminal className="h-3.5 w-3.5" /> Commands</p>
                    <CodeBlock code={`# Configure AWS CLI (if not already done)\naws configure\n# Enter your access key, secret key, region ap-south-1, output json\n\n# Verify\naws sts get-caller-identity`} label="AWS CLI configuration" />
                  </div>
                )}
                {!step.script && step.id === 3 && (
                  <div>
                    <p className="text-xs font-semibold text-slate-700 mb-1.5 flex items-center gap-1.5"><Terminal className="h-3.5 w-3.5" /> Command</p>
                    <CodeBlock code={`cd infrastructure\nterraform init`} label="terraform init" />
                  </div>
                )}
                {!step.script && step.id === 5 && (
                  <div>
                    <p className="text-xs font-semibold text-slate-700 mb-1.5 flex items-center gap-1.5"><Terminal className="h-3.5 w-3.5" /> Commands</p>
                    <CodeBlock code={`# SSH to App-A via the bastion\nssh ewb-app-a\n\n# From App-A, try to ping App-B (should fail before peering)\nping -c 4 10.20.1.10\n# Expected: 100% packet loss – no route to VPC B yet\n\n# ssh ewb-app-a should work (via ProxyJump)\n# ssh ewb-app-b should NOT work (no route)`} label="Baseline test" />
                  </div>
                )}
                {step.id === 9 && (
                  <div>
                    <p className="text-xs font-semibold text-slate-700 mb-1.5 flex items-center gap-1.5"><FileText className="h-3.5 w-3.5" /> Instructions</p>
                    <div className="rounded-md border border-slate-200 p-3 text-xs text-slate-600 space-y-1">
                      <p>1. Run <code className="bg-slate-100 px-1 rounded">./collect-inventory.sh</code> to produce inventory.json</p>
                      <p>2. Import it into this app (Inventory page) to see retrieved IDs and states</p>
                      <p>3. Go to the Testing Lab and paste real terminal output for each test</p>
                      <p>4. Take screenshots of the output and attach them as evidence</p>
                      <p>5. Use the Documentation page to generate your submission report</p>
                    </div>
                  </div>
                )}
                <div>
                  <p className="text-xs font-semibold text-slate-700 mb-1">Expected result</p>
                  <p className="text-xs text-slate-500">
                    {step.id === 1 && 'AWS CLI, Terraform, and SSH are installed and callable from the terminal.'}
                    {step.id === 2 && 'aws sts get-caller-identity returns your account ID and ARN without error.'}
                    {step.id === 3 && 'Terraform downloads providers and initializes the backend successfully.'}
                    {step.id === 4 && 'Two VPCs, three subnets, one IGW, three route tables, three SGs, and three EC2 instances are created. The bastion gets a public IP.'}
                    {step.id === 5 && 'ping from App-A to App-B fails with 100% packet loss. ssh ewb-app-a works but ssh ewb-app-b does not.'}
                    {step.id === 6 && 'A VPC peering connection is created and accepted. Status reaches Active.'}
                    {step.id === 7 && 'Peer routes are present and active in all three route tables (a-public, a-private, b-private).'}
                    {step.id === 8 && 'Forward ping (App-A→App-B) gets 4 replies, 0% loss. Reverse ping (App-B→App-A) gets 4 replies. ssh ewb-app-b succeeds via ProxyJump.'}
                    {step.id === 9 && 'inventory.json is produced. Real terminal output and screenshots are captured for the report.'}
                    {step.id === 10 && 'All resources are destroyed. No EC2, EBS, or public IPv4 charges remain for this project.'}
                  </p>
                </div>
                <Button variant={done ? 'outline' : 'primary'} size="sm" onClick={() => toggleStep(step.id)}>
                  {done ? 'Mark as not done' : 'Mark as done'}
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
