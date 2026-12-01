import { useState } from 'react';
import { useApp } from '@/hooks/useApp';
import { PLAN } from '@/config/plan';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { CodeBlock } from '@/components/ui/CodeBlock';
import { Button } from '@/components/ui/Button';
import { Wrench, Search, ChevronDown, ChevronRight, Terminal, AlertTriangle, Network, Shield, Link2 } from 'lucide-react';
import { validateInventory } from '@/utils/validate';

interface Issue {
  id: string;
  symptom: string;
  category: 'Network' | 'Security' | 'Peering' | 'SSH';
  cause: string;
  diagnosis: string;
  fix: string;
  command?: string;
}

const ISSUES: Issue[] = [
  {
    id: 'ssh-timeout-bastion',
    symptom: 'SSH to the bastion times out (no response)',
    category: 'SSH',
    cause: 'Your public IP changed, or the bastion SG source does not include your current IP.',
    diagnosis: 'Check your current public IP with curl ifconfig.me. Compare it to the source in ewb-sg-bastion.',
    fix: 'Update the bastion security group inbound rule to your current public IP /32. Never use 0.0.0.0/0.',
    command: 'curl ifconfig.me\n# Then update the SG rule in AWS Console or:\naws ec2 authorize-security-group-ingress --group-id <sg-id> --protocol tcp --port 22 --cidr <YOUR_IP>/32',
  },
  {
    id: 'ping-no-response',
    symptom: 'Peering is Active but ping from App-A to App-B returns no replies',
    category: 'Peering',
    cause: 'Missing return route in VPC B, or missing peer route in VPC A, or ICMP not allowed in the security group.',
    diagnosis: '1. Check all three route tables have a peering route. 2. Check ewb-sg-app-b allows ICMP type 8 from 10.10.2.10/32. 3. Check the peering is Active.',
    fix: 'Add the missing route(s). VPC B route table must have 10.10.0.0/16 → peering. VPC A tables must have 10.20.0.0/16 → peering.',
    command: '# Check routes\naws ec2 describe-route-tables --filters "Name=tag:Name,Values=ewb-rt-*" --query "RouteTables[].{Name:Tags[?Key==`Name`].Value|[0],Routes:Routes}"\n\n# Add missing route (example for VPC B)\naws ec2 create-route --route-table-id <rt-b-id> --destination-cidr-block 10.10.0.0/16 --vpc-peering-connection-id <peer-id>',
  },
  {
    id: 'peering-pending',
    symptom: 'Peering connection stays in pending-acceptance',
    category: 'Peering',
    cause: 'The accepter VPC owner has not accepted the peering request. In a same-account setup this is a manual step.',
    diagnosis: 'Check the peering status. If pending-acceptance, you need to accept it.',
    fix: 'Accept the peering connection in the AWS Console or via CLI.',
    command: 'aws ec2 accept-vpc-peering-connection --vpc-peering-connection-id <peer-id>',
  },
  {
    id: 'proxyjump-fails',
    symptom: 'ssh ewb-app-b fails even though ssh ewb-app-a works',
    category: 'SSH',
    cause: 'The public route table (ewb-rt-a-public) is missing the 10.20.0.0/16 → peering route. ProxyJump opens a TCP connection from the bastion to App-B, so the bastion needs a route to VPC B.',
    diagnosis: 'Check ewb-rt-a-public has a route for 10.20.0.0/16 targeting the peering connection.',
    fix: 'Add 10.20.0.0/16 → peering to ewb-rt-a-public.',
    command: 'aws ec2 create-route --route-table-id <rt-a-public-id> --destination-cidr-block 10.20.0.0/16 --vpc-peering-connection-id <peer-id>',
  },
  {
    id: 'app-has-public-ip',
    symptom: 'App-A or App-B has a public IP address',
    category: 'Security',
    cause: 'The subnet mapPublicIpOnLaunch is set to true, or a public IP was assigned at launch.',
    diagnosis: 'Check the subnet settings and instance details.',
    fix: 'Terminate the instance and relaunch in a subnet with mapPublicIpOnLaunch=false. Private instances must not have public IPs.',
  },
  {
    id: 'ssh-permission-denied',
    symptom: 'SSH returns "Permission denied (publickey)"',
    category: 'SSH',
    cause: 'The key file permissions are too open, or the wrong key is being used.',
    diagnosis: 'Check that ~/.ssh/ewb-lab.pem has 400 permissions and your SSH config points to it.',
    fix: 'Set the correct permissions and verify the key path.',
    command: 'chmod 400 ~/.ssh/ewb-lab.pem\nssh -i ~/.ssh/ewb-lab.pem ec2-user@<bastion-ip>',
  },
];

const CATEGORY_META: Record<Issue['category'], { icon: typeof Network; color: string }> = {
  Network: { icon: Network, color: 'text-[#38BDF8]' },
  Security: { icon: Shield, color: 'text-red-500' },
  Peering: { icon: Link2, color: 'text-green-500' },
  SSH: { icon: Terminal, color: 'text-[#FF9900]' },
};

export function TroubleshootingPage() {
  const { inventory } = useApp();
  const [expanded, setExpanded] = useState<string | null>(ISSUES[0].id);
  const [query, setQuery] = useState('');

  const checks = validateInventory(inventory);
  const failedChecks = checks.filter((c) => c.result === 'fail');

  const filtered = ISSUES.filter((i) =>
    !query ||
    i.symptom.toLowerCase().includes(query.toLowerCase()) ||
    i.cause.toLowerCase().includes(query.toLowerCase()) ||
    i.category.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Troubleshooting</h1>
        <p className="mt-1 text-sm text-slate-500">Common issues, root causes, and step-by-step fixes. Search by symptom or category.</p>
      </div>

      {inventory && failedChecks.length > 0 && (
        <Card className="border-red-200 bg-red-50">
          <CardContent className="p-4">
            <div className="flex items-start gap-2">
              <AlertTriangle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
              <div className="text-xs text-red-900">
                <p className="font-semibold">{failedChecks.length} validation check(s) failed in your imported inventory</p>
                <ul className="mt-1.5 space-y-1">
                  {failedChecks.map((c) => (
                    <li key={c.id} className="flex items-start gap-1.5">
                      <span className="font-medium">{c.name}:</span>
                      <span>{c.explanation}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {inventory && failedChecks.length === 0 && (
        <Card className="border-green-200 bg-green-50">
          <CardContent className="p-4">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-green-600" />
              <p className="text-xs text-green-900 font-medium">All validation checks passed. No issues detected in the imported inventory.</p>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="p-4">
          <div className="flex items-center gap-2 rounded-md border border-slate-300 bg-white px-3 py-2">
            <Search className="h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search issues by symptom, cause, or category..."
              className="flex-1 text-sm bg-transparent outline-none placeholder:text-slate-400"
            />
          </div>
        </CardContent>
      </Card>

      <div className="space-y-3">
        {filtered.map((issue) => {
          const isOpen = expanded === issue.id;
          const meta = CATEGORY_META[issue.category];
          const Icon = meta.icon;
          return (
            <Card key={issue.id}>
              <button
                onClick={() => setExpanded(isOpen ? null : issue.id)}
                className="w-full text-left"
              >
                <CardHeader>
                  <div className="flex items-start gap-3">
                    <Icon className={`h-5 w-5 shrink-0 mt-0.5 ${meta.color}`} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <CardTitle className="text-sm">{issue.symptom}</CardTitle>
                        <Badge variant="outline" className="text-[9px]">{issue.category}</Badge>
                      </div>
                    </div>
                    {isOpen ? <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" /> : <ChevronRight className="h-4 w-4 text-slate-400 shrink-0" />}
                  </div>
                </CardHeader>
              </button>
              {isOpen && (
                <CardContent className="space-y-4">
                  <div>
                    <p className="text-xs font-semibold text-slate-700 mb-1">Root cause</p>
                    <p className="text-xs text-slate-600">{issue.cause}</p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-slate-700 mb-1">Diagnosis</p>
                    <p className="text-xs text-slate-600">{issue.diagnosis}</p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-slate-700 mb-1">Fix</p>
                    <p className="text-xs text-slate-600">{issue.fix}</p>
                  </div>
                  {issue.command && (
                    <div>
                      <p className="text-xs font-semibold text-slate-700 mb-1.5 flex items-center gap-1.5"><Terminal className="h-3.5 w-3.5" /> Command(s)</p>
                      <CodeBlock code={issue.command} label="Diagnostic / fix" />
                    </div>
                  )}
                </CardContent>
              )}
            </Card>
          );
        })}
        {filtered.length === 0 && (
          <Card>
            <CardContent className="p-8 text-center">
              <Wrench className="h-8 w-8 text-slate-300 mx-auto mb-2" />
              <p className="text-sm text-slate-500">No issues match your search.</p>
            </CardContent>
          </Card>
        )}
      </div>

      <Card className="border-slate-200 bg-slate-50">
        <CardHeader>
          <CardTitle className="text-sm">Debugging Checklist</CardTitle>
          <CardDescription>Work through these in order when connectivity fails</CardDescription>
        </CardHeader>
        <CardContent>
          <ol className="space-y-2 text-xs text-slate-600">
            <li className="flex gap-2"><span className="font-bold text-[#FF9900]">1.</span> Is the peering connection Active? (not pending-acceptance)</li>
            <li className="flex gap-2"><span className="font-bold text-[#FF9900]">2.</span> Does every route table have a peer route in both directions?</li>
            <li className="flex gap-2"><span className="font-bold text-[#FF9900]">3.</span> Do the security groups allow ICMP type 8 from the correct source /32?</li>
            <li className="flex gap-2"><span className="font-bold text-[#FF9900]">4.</span> Can you SSH to the bastion? (tests public path + SG)</li>
            <li className="flex gap-2"><span className="font-bold text-[#FF9900]">5.</span> Can you SSH to App-A via ProxyJump? (tests private route in VPC A)</li>
            <li className="flex gap-2"><span className="font-bold text-[#FF9900]">6.</span> Can you SSH to App-B via ProxyJump? (tests public→peer route)</li>
            <li className="flex gap-2"><span className="font-bold text-[#FF9900]">7.</span> Does forward ping work? Does reverse ping work? (both need return routes)</li>
          </ol>
        </CardContent>
      </Card>
    </div>
  );
}
