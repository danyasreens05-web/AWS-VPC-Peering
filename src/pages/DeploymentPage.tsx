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
  const { completedSteps, toggleStep, stepOutputs, setStepOutput, settings, logActivity } = useApp();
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

  const commandsForStep = (id: number) => {
    const shellQuote = (value: string) => `'${value.replace(/'/g, "'\\''")}'`;
    const directory = shellQuote(settings.terraformPath || 'infrastructure/terraform');
    const profile = settings.profile ? `AWS_PROFILE=${shellQuote(settings.profile)} ` : '';
    const region = shellQuote(settings.region);
    const commands: Record<number, string> = {
      1: `${profile}aws sts get-caller-identity\nterraform -version\nssh -V`,
      2: `${profile}aws configure list\n${profile}aws ec2 describe-vpcs --region ${region} --output json`,
      3: `cd ${directory}\nterraform init`,
      4: `cd ${directory}\n${profile}terraform apply -var='enable_peering=false' -target=aws_vpc.vpc_a -target=aws_vpc.vpc_b -target=aws_subnet.public_a -target=aws_subnet.private_a -target=aws_subnet.private_b -target=aws_internet_gateway.igw_a -target=aws_route_table.rt_a_public -target=aws_route_table.rt_a_private -target=aws_route_table.rt_b_private -target=aws_route_table_association.a_public -target=aws_route_table_association.a_private -target=aws_route_table_association.b_private -target=aws_route.a_public_default -target=aws_security_group.bastion -target=aws_security_group.app_a -target=aws_security_group.app_b -target=aws_vpc_security_group_ingress_rule.bastion_ssh -target=aws_vpc_security_group_ingress_rule.app_a_ssh -target=aws_vpc_security_group_ingress_rule.app_a_icmp_from_b -target=aws_vpc_security_group_ingress_rule.app_b_ssh -target=aws_vpc_security_group_ingress_rule.app_b_icmp_from_a -target=aws_vpc_security_group_egress_rule.bastion_egress -target=aws_vpc_security_group_egress_rule.app_a_egress -target=aws_vpc_security_group_egress_rule.app_b_egress -target=aws_instance.bastion -target=aws_instance.app_a -target=aws_instance.app_b`,
      5: `ssh ewb-app-a 'ping -c 4 10.20.1.10'\nssh ewb-app-a 'curl --connect-timeout 3 http://10.20.1.10 || true'\nssh ewb-app-a 'traceroute -m 5 10.20.1.10 || true'`,
      6: `cd ${directory}\n${profile}terraform apply -var='enable_peering=true'`,
      7: `${profile}aws ec2 describe-route-tables --region ${region} --output json`,
      8: `ssh ewb-bastion 'ssh ewb-app-a "ping -c 4 10.20.1.10; curl --connect-timeout 3 http://10.20.1.10; traceroute -m 5 10.20.1.10"'`,
      9: `cd ${directory}\n${profile}terraform output -json > terraform-output.json\n${profile}aws ec2 describe-vpcs --region ${region} --output json`,
      10: `cd ${directory}\n${profile}terraform destroy`,
    };
    return commands[id] || '';
  };

  const simulateStep = (id: number) => {
    const output = `[${new Date().toISOString()}] Simulation only — no AWS or Terraform command was executed.\n$ ${commandsForStep(id).split('\n').join('\n$ ')}\n\nStep ${id} (${PLAN.deploymentSteps.find((step) => step.id === id)?.name}) simulated successfully.`;
    setStepOutput(id, output);
    if (!completedSteps[id]) toggleStep(id);
    logActivity('Terraform workflow step simulated', `Step ${id}: ${PLAN.deploymentSteps.find((step) => step.id === id)?.name}`);
    toast.success(`Step ${id} simulation saved`);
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

      <div>
        <h2 className="text-lg font-semibold text-slate-900">Preparation references</h2>
        <p className="mt-1 text-sm text-slate-600">Review the scripts and Terraform variables before starting the deployment steps.</p>
      </div>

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
      <h2 className="text-lg font-semibold text-slate-900">Secure access configuration</h2>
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
        <div>
          <h2 className="text-lg font-bold text-slate-900">10-Step Deployment</h2>
          <p className="mt-1 text-sm text-slate-600">Follow the sequence, record terminal output, and mark progress as you complete each step.</p>
        </div>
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
                    <CodeBlock code={commandsForStep(step.id)} label={`Step ${step.id} CLI commands`} />
                  </div>
                )}
                {!step.script && step.id === 2 && (
                  <div>
                    <p className="text-xs font-semibold text-slate-700 mb-1.5 flex items-center gap-1.5"><Terminal className="h-3.5 w-3.5" /> Commands</p>
                    <CodeBlock code={commandsForStep(step.id)} label="AWS CLI configuration" />
                  </div>
                )}
                {!step.script && step.id === 3 && (
                  <div>
                    <p className="text-xs font-semibold text-slate-700 mb-1.5 flex items-center gap-1.5"><Terminal className="h-3.5 w-3.5" /> Command</p>
                    <CodeBlock code={commandsForStep(step.id)} label="terraform init" />
                  </div>
                )}
                {!step.script && step.id === 5 && (
                  <div>
                    <p className="text-xs font-semibold text-slate-700 mb-1.5 flex items-center gap-1.5"><Terminal className="h-3.5 w-3.5" /> Commands</p>
                    <CodeBlock code={commandsForStep(step.id)} label="Baseline test commands" />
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
                {!step.script && ![2, 3, 5, 9].includes(step.id) && (
                  <div>
                    <p className="text-xs font-semibold text-slate-700 mb-1.5 flex items-center gap-1.5"><Terminal className="h-3.5 w-3.5" /> Commands</p>
                    <CodeBlock code={commandsForStep(step.id)} label={`Step ${step.id} commands`} />
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" onClick={() => simulateStep(step.id)}>Run simulation</Button>
                  <details className="w-full rounded-md border border-slate-200 p-3">
                    <summary className="cursor-pointer text-xs font-semibold text-slate-700">Terminal output drawer {stepOutputs[step.id] ? '(saved)' : ''}</summary>
                    <textarea
                      value={stepOutputs[step.id] || ''}
                      onChange={(event) => setStepOutput(step.id, event.target.value)}
                      placeholder="Paste real terminal output or run the safe simulation above..."
                      className="mt-3 min-h-[110px] w-full rounded-md border border-slate-300 p-2 font-mono text-[11px]"
                      aria-label={`Terminal output for step ${step.id}`}
                    />
                    <Button
                      className="mt-2"
                      variant="outline"
                      size="sm"
                      disabled={!stepOutputs[step.id]?.trim()}
                      onClick={() => {
                        if (!completedSteps[step.id]) toggleStep(step.id);
                        logActivity('Terraform terminal output recorded', `Step ${step.id}: ${PLAN.deploymentSteps.find((item) => item.id === step.id)?.name}`);
                        toast.success(`Step ${step.id} output recorded`);
                      }}
                    >
                      Record output and complete step
                    </Button>
                  </details>
                </div>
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
