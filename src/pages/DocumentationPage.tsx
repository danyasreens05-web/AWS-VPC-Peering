import { useApp } from '@/hooks/useApp';
import { PLAN } from '@/config/plan';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input, Label, Textarea } from '@/components/ui/Input';
import { validateInventory, getSecuritySummary, deriveDeployStatus, derivePhase, getConnectivityStatus } from '@/utils/validate';
import { downloadJson } from '@/services/inventory';
import { toast } from 'sonner';
import { FileText, Download, Copy, CheckCircle2, AlertTriangle, Printer } from 'lucide-react';
import { useState } from 'react';

const SECTIONS = [
  '1. Title Page',
  '2. Student Information',
  '3. Project Summary',
  '4. Region & Topology',
  '5. VPC Configuration',
  '6. Subnet Configuration',
  '7. Internet Gateway',
  '8. Route Tables',
  '9. Security Groups',
  '10. EC2 Instances',
  '11. VPC Peering Connection',
  '12. SSH Architecture (Bastion + ProxyJump)',
  '13. Deployment Steps',
  '14. Deployment Status',
  '15. Security Validation',
  '16. Connectivity Test Results',
  '17. Test Details (per test)',
  '18. Controlled Failure Evidence',
  '19. Infrastructure Inventory',
  '20. Cleanup Evidence',
  '21. Learning Outcomes',
  '22. Conclusion & Activity Log',
];

export function DocumentationPage() {
  const { inventory, tests, docForm, updateDocForm, activities, cleanupEvidence, completedSteps, settings } = useApp();
  const [copied, setCopied] = useState(false);

  const deployStatus = deriveDeployStatus(inventory);
  const phase = derivePhase(inventory);
  const checks = validateInventory(inventory, settings.adminCidr);
  const securitySummary = getSecuritySummary(checks);
  const testList = Object.values(tests);
  const connectivity = getConnectivityStatus(testList);
  const completedCount = Object.values(completedSteps).filter(Boolean).length;

  const generateReport = () => {
    const passedTests = testList.filter((t) => t.status === 'passed-manual' || t.status === 'passed-automated');
    const failedTests = testList.filter((t) => t.status === 'failed');
    const t6 = tests['t6'];
    const supplied = (value: string | number | boolean | null | undefined) => {
      if (value === undefined || value === null || value === '' || value === 'unknown') return 'Unknown / not supplied';
      return String(value);
    };
    const publicIp = (value: string | null | undefined) => value === undefined ? 'Unknown / not supplied' : value || 'None';

    return `# ${docForm.projectTitle || PLAN.project.fullTitle}

## 1. Title Page
**${docForm.projectTitle || PLAN.project.fullTitle}**
Course: ${PLAN.project.course}
Region: ${PLAN.region} (${PLAN.regionName})
Project Tag: ${PLAN.project.tagKey}=${PLAN.project.tagValue}

## 2. Student Information
- **Name:** ${docForm.fullName || '<not filled>'}
- **Batch:** ${docForm.batch || '<not filled>'}
- **Region:** ${docForm.region}
- **Completion Date:** ${docForm.completionDate || '<not filled>'}

## 3. Project Summary
This project demonstrates VPC peering between two VPCs in the ${PLAN.regionName} (${PLAN.region}) region.
VPC A (${PLAN.vpcs[0].cidr}) hosts a public bastion and a private app server.
VPC B (${PLAN.vpcs[1].cidr}) hosts a private app server only (no IGW).
A VPC peering connection (${PLAN.peering.name}) connects them for private communication.
The bastion is the only publicly reachable host; App-A and App-B are accessed via SSH ProxyJump.

## 4. Region & Topology
- Region: ${PLAN.region} (${PLAN.regionName})
- Availability Zone: ${PLAN.subnets[0].az}
- VPC A CIDR: ${PLAN.vpcs[0].cidr}
- VPC B CIDR: ${PLAN.vpcs[1].cidr}
- Peering: same account, same region

## 5. VPC Configuration
${PLAN.vpcs.map((v) => `- **${v.name}**: CIDR ${v.cidr}, purpose: ${v.purpose}${inventory ? `, ID: ${inventory.vpcs.find((i) => i.name === v.name)?.id || '—'}, state: ${inventory.vpcs.find((i) => i.name === v.name)?.state || '—'}` : ''}`).join('\n')}

## 6. Subnet Configuration
${PLAN.subnets.map((s) => `- **${s.name}**: VPC ${s.vpcName}, CIDR ${s.cidr}, AZ ${s.az}, mapPublicIpOnLaunch=${s.mapPublicIpOnLaunch}, purpose: ${s.purpose}${inventory ? `, ID: ${inventory.subnets.find((i) => i.name === s.name)?.id || '—'}` : ''}`).join('\n')}

## 7. Internet Gateway
${PLAN.internetGateways.map((g) => `- **${g.name}**: attached to ${g.vpcName}, state: ${g.state}, purpose: ${g.purpose}${inventory ? `, ID: ${inventory.internetGateways.find((i) => i.name === g.name)?.id || '—'}` : ''}`).join('\n')}
VPC B has NO internet gateway by design.

## 8. Route Tables
${PLAN.routeTables.map((rt) => {
      const retrieved = inventory?.routeTables.find((i) => i.name === rt.name);
      return `- **${rt.name}**: VPC ${rt.vpcName}, subnet ${rt.associatedSubnet}, purpose: ${rt.purpose}\n  Configured routes:\n${rt.routes.map((r) => `  - ${r.destination} → ${r.target} (Phase ${r.phase}: ${r.explanation})`).join('\n')}${retrieved ? `\n  Retrieved ID: ${retrieved.id}\n  Retrieved routes:\n${retrieved.routes.map((r) => `  - ${r.destination} → ${r.target} (${r.state})`).join('\n') || '  - No routes retrieved'}` : ''}`;
    }).join('\n\n')}

## 9. Security Groups
${PLAN.securityGroups.map((sg) => `- **${sg.name}**: VPC ${sg.vpcName}, attached to ${sg.attachedInstance}, purpose: ${sg.purpose}\n  Inbound rules:\n${sg.rules.filter((r) => r.direction === 'inbound').map((r) => `  - ${r.protocol.toUpperCase()} ${r.fromPort}-${r.toPort} from ${r.source}: ${r.description}`).join('\n')}${inventory ? `\n  Retrieved ID: ${inventory.securityGroups.find((i) => i.name === sg.name)?.id || '—'}` : ''}`).join('\n\n')}

## 10. EC2 Instances
${PLAN.instances.map((inst) => `- **${inst.name}**: VPC ${inst.vpcName}, subnet ${inst.subnetName}, private IP ${inst.privateIp}, public IP: ${inst.publicIp ? 'yes' : 'no'}, type ${inst.instanceType}, AMI ${inst.ami}, SG ${inst.securityGroup}, purpose: ${inst.purpose}${inventory ? `, ID: ${inventory.instances.find((i) => i.name === inst.name)?.id || '—'}, state: ${inventory.instances.find((i) => i.name === inst.name)?.state || '—'}` : ''}`).join('\n')}

## 11. VPC Peering Connection
- Name: ${PLAN.peering.name}
- Requester: ${PLAN.peering.requester} (${PLAN.peering.requesterCidr})
- Accepter: ${PLAN.peering.accepter} (${PLAN.peering.accepterCidr})
- Same account: ${PLAN.peering.sameAccount}
- Same region: ${PLAN.peering.sameRegion}
- Target status: ${PLAN.peering.targetStatus}
- Purpose: ${PLAN.peering.purpose}
${inventory?.peering ? `- Retrieved ID: ${inventory.peering.id}, status: ${inventory.peering.statusCode}` : '- Not in inventory (evidence pending)'}

## 12. SSH Architecture (Bastion + ProxyJump)
- Key pair: ${PLAN.sshConfig.keyPair} (key file: ${PLAN.sshConfig.keyFile})
- User: ${PLAN.sshConfig.user}
- Bastion: ${PLAN.sshConfig.hosts[0].alias} (public IP, no ProxyJump)
- App-A: ${PLAN.sshConfig.hosts[1].alias} (private IP, ProxyJump via bastion)
- App-B: ${PLAN.sshConfig.hosts[2].alias} (private IP, ProxyJump via bastion)
- Only the bastion is publicly reachable. App servers are accessed via ProxyJump through the bastion.

## 13. Deployment Steps
${PLAN.deploymentSteps.map((s) => `- [${completedSteps[s.id] ? 'x' : ' '}] Step ${s.id}: ${s.name} — ${s.description} ${s.script ? `(script: ${s.script})` : ''}`).join('\n')}

## 14. Deployment Status
- Status: ${deployStatus}
- Phase: ${phase}
- Steps completed: ${completedCount}/${PLAN.deploymentSteps.length}

## 15. Security Validation
- Passed: ${securitySummary.pass}
- Failed: ${securitySummary.fail}
- Unknown: ${securitySummary.unknown}
- Result: ${securitySummary.pass}/12 passed

### Check Details
${checks.map((c) => `- [${c.result.toUpperCase()}] ${c.name} (${c.category}): ${c.explanation}`).join('\n')}

## 16. Connectivity Test Results
- Overall: ${connectivity.label} — ${connectivity.explanation}
- Tests passed: ${passedTests.length}
- Tests failed: ${failedTests.length}
- Automated passes: ${testList.filter((t) => t.status === 'passed-automated').length}
- Manual passes: ${testList.filter((t) => t.status === 'passed-manual').length}

### Isolation Proof Comparison
- Baseline before peering: ${tests.t1?.actualOutput ? tests.t1.actualOutput : 'Not run — expected 100% packet loss / timeout.'}
- Post-peering: ${tests.t2?.actualOutput ? tests.t2.actualOutput : 'Not run — expected 0% packet loss / <5ms RTT.'}

## 17. Test Details (per test)
${testList.length === 0 ? 'No tests recorded yet.' : testList.map((t) => `### ${t.name}
- **Status:** ${t.status}
- **Location:** ${t.location || 'N/A'}
- **Timestamp:** ${t.timestamp || 'N/A'}
${t.parsedResult ? `- **Parsed:** ${t.parsedResult.transmitted} transmitted, ${t.parsedResult.received} received, ${t.parsedResult.loss}% loss` : ''}
${Math.max(t.screenshotIds?.length || 0, t.screenshotDataUrls?.length || 0) ? `- **Screenshots:** ${Math.max(t.screenshotIds?.length || 0, t.screenshotDataUrls?.length || 0)} attached (stored locally in browser IndexedDB)` : ''}
${t.actualOutput ? `\n**Output:**\n\`\`\`\n${t.actualOutput}\n\`\`\`` : ''}
${t.notes ? `\n**Notes:** ${t.notes}` : ''}`).join('\n\n')}

## 18. Controlled Failure Evidence
${t6 ? `### ${t6.name}
- **Status:** ${t6.status}
- **Timestamp:** ${t6.timestamp || 'N/A'}
${t6.actualOutput ? `**Output:**\n\`\`\`\n${t6.actualOutput}\n\`\`\`` : 'No output recorded.'}
${t6.notes ? `**Notes:** ${t6.notes}` : ''}` : 'Controlled failure test not recorded yet.'}

## 19. Infrastructure Inventory
${inventory ? `**Generated at:** ${inventory.generatedAt}
**Source:** ${inventory.source || 'legacy inventory JSON'}
**Phase:** ${inventory.phase}
**Region:** ${supplied(inventory.region)}

### VPCs
${inventory.vpcs.map((v) => `- ${v.name} (${v.id}): ${supplied(v.cidr)}, state=${supplied(v.state)}`).join('\n')}

### Subnets
${inventory.subnets.map((s) => `- ${s.name} (${s.id}): VPC ${supplied(s.vpcId)}, ${supplied(s.cidr)}, AZ ${supplied(s.az)}, mapPublicIp=${supplied(s.mapPublicIpOnLaunch)}`).join('\n')}

### Internet Gateways
${inventory.internetGateways.length ? inventory.internetGateways.map((g) => `- ${g.name} (${g.id}): attachedVpc=${supplied(g.attachedVpcId)}, state=${supplied(g.state)}`).join('\n') : 'Unknown / not supplied'}

### Route Tables
${inventory.routeTables.map((rt) => `- ${rt.name} (${rt.id}): VPC ${supplied(rt.vpcId)}, subnets=[${rt.associatedSubnetIds.length ? rt.associatedSubnetIds.join(', ') : 'Unknown / not supplied'}], routes:\n${rt.routes.length ? rt.routes.map((r) => `  - ${r.destination} → ${r.target} (${supplied(r.state)})`).join('\n') : '  - Unknown / not supplied'}`).join('\n\n')}

### Security Groups
${inventory.securityGroups.map((sg) => `- ${sg.name} (${sg.id}): VPC ${supplied(sg.vpcId)}, rules:\n${sg.rules.length ? sg.rules.map((r) => `  - ${r.direction} ${r.protocol} ${r.fromPort}-${r.toPort} from ${r.source}: ${r.description}`).join('\n') : inventory.source === 'terraform-output' ? '  - Unknown / not supplied' : '  - No rules retrieved'}`).join('\n\n')}

### Instances
${inventory.instances.map((i) => `- ${i.name} (${i.id}): state=${supplied(i.state)}, privateIp=${supplied(i.privateIp)}, publicIp=${publicIp(i.publicIp)}, subnet=${supplied(i.subnetId)}, type=${supplied(i.instanceType)}`).join('\n')}

### Peering
${inventory.peering ? `- ${inventory.peering.name} (${inventory.peering.id}): ${supplied(inventory.peering.statusCode)}, requester=${supplied(inventory.peering.requesterVpcId)}, accepter=${supplied(inventory.peering.accepterVpcId)}` : 'Unknown / not supplied'}` : 'No inventory imported.'}

## 20. Cleanup Evidence
${cleanupEvidence ? `Cleanup completed at ${cleanupEvidence.timestamp}\n\n**Output:**\n\`\`\`\n${cleanupEvidence.output}\n\`\`\`` : 'No cleanup evidence recorded.'}

## 21. Learning Outcomes
${docForm.learningOutcomes || '<not filled>'}

## 22. Conclusion & Activity Log
${docForm.conclusion || '<not filled>'}

### Activity Log
${activities.length === 0 ? 'No activities recorded.' : activities.map((a) => `- [${new Date(a.timestamp).toLocaleString()}] ${a.action}: ${a.detail}`).join('\n')}

---
Generated by VPC Peering Dashboard on ${new Date().toISOString()}`;
  };

  const report = generateReport();

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(report);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      toast.success('Report copied to clipboard');
    } catch {
      toast.error('Could not copy to clipboard');
    }
  };

  const handleDownload = () => {
    downloadJson({ report, docForm, inventory, tests, checks, activities, cleanupEvidence }, 'vpc-peering-report.json');
    toast.success('Report bundle downloaded');
  };

  const handleDownloadMd = () => {
    const blob = new Blob([report], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'vpc-peering-report.md';
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Markdown report downloaded');
  };

  const handleExportPdf = () => {
    const name = (docForm.fullName || 'Student').replace(/[^a-zA-Z0-9]/g, '_');
    const originalTitle = document.title;
    document.title = `${name}_EWB_VPC_Peering`;
    setTimeout(() => {
      window.print();
      setTimeout(() => { document.title = originalTitle; }, 1000);
    }, 100);
    toast.info('Print dialog opened — save as PDF from there');
  };

  const requiredFields = ['fullName', 'batch', 'completionDate', 'learningOutcomes', 'conclusion'];
  const filledCount = requiredFields.filter((f) => (docForm as unknown as Record<string, string>)[f]?.trim()).length;

  const renderSection = (title: string, content: React.ReactNode) => (
    <div className="print-section mb-6">
      <h2 className="text-sm font-bold text-slate-900 border-b border-slate-200 pb-1 mb-2">{title}</h2>
      <div className="text-xs text-slate-600 space-y-1">{content}</div>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="no-print">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Documentation & Submission</h1>
            <p className="mt-1 text-sm text-slate-500">Fill in your details, then generate, export, or print your project report.</p>
          </div>
        </div>

        <Card className={filledCount === requiredFields.length ? 'border-green-200 bg-green-50' : 'border-amber-200 bg-amber-50'}>
          <CardContent className="p-4">
            <div className="flex items-center gap-2">
              {filledCount === requiredFields.length ? <CheckCircle2 className="h-5 w-5 text-green-600" /> : <AlertTriangle className="h-5 w-5 text-amber-600" />}
              <p className="text-xs font-medium text-slate-800">Report form: {filledCount}/{requiredFields.length} required fields filled</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Report Details</CardTitle>
            <CardDescription>These fields appear in the generated report</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="fullName">Full Name *</Label>
                <Input id="fullName" value={docForm.fullName} onChange={(e) => updateDocForm({ fullName: e.target.value })} placeholder="Your name" className="mt-1" />
              </div>
              <div>
                <Label htmlFor="batch">Batch *</Label>
                <Input id="batch" value={docForm.batch} onChange={(e) => updateDocForm({ batch: e.target.value })} placeholder="e.g. EWB-2026-A" className="mt-1" />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="projectTitle">Project Title</Label>
                <Input id="projectTitle" value={docForm.projectTitle} onChange={(e) => updateDocForm({ projectTitle: e.target.value })} className="mt-1" />
              </div>
              <div>
                <Label htmlFor="completionDate">Completion Date *</Label>
                <Input id="completionDate" type="date" value={docForm.completionDate} onChange={(e) => updateDocForm({ completionDate: e.target.value })} className="mt-1" />
              </div>
            </div>
            <div>
              <Label htmlFor="region">Region</Label>
              <Input id="region" value={docForm.region} onChange={(e) => updateDocForm({ region: e.target.value })} className="mt-1" />
            </div>
            <div>
              <Label htmlFor="learningOutcomes">Learning Outcomes *</Label>
              <Textarea id="learningOutcomes" value={docForm.learningOutcomes} onChange={(e) => updateDocForm({ learningOutcomes: e.target.value })} placeholder="What did you learn? (VPC peering, private connectivity, security groups, route tables, bastion architecture...)" className="mt-1 min-h-[100px]" />
            </div>
            <div>
              <Label htmlFor="conclusion">Conclusion *</Label>
              <Textarea id="conclusion" value={docForm.conclusion} onChange={(e) => updateDocForm({ conclusion: e.target.value })} placeholder="Summarize the outcome. Was peering successful? Did both ping tests pass? What was the key insight?" className="mt-1 min-h-[100px]" />
            </div>
          </CardContent>
        </Card>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Card><CardContent className="p-3"><p className="text-xs text-slate-500">Inventory</p><p className="text-sm font-semibold text-slate-900 mt-0.5">{inventory ? 'Imported' : 'Missing'}</p></CardContent></Card>
          <Card><CardContent className="p-3"><p className="text-xs text-slate-500">Tests recorded</p><p className="text-sm font-semibold text-slate-900 mt-0.5">{testList.length}/6</p></CardContent></Card>
          <Card><CardContent className="p-3"><p className="text-xs text-slate-500">Security checks</p><p className="text-sm font-semibold text-slate-900 mt-0.5">{securitySummary.pass} pass / {securitySummary.fail} fail</p></CardContent></Card>
          <Card><CardContent className="p-3"><p className="text-xs text-slate-500">Cleanup evidence</p><p className="text-sm font-semibold text-slate-900 mt-0.5">{cleanupEvidence ? 'Recorded' : 'Missing'}</p></CardContent></Card>
        </div>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between flex-wrap gap-2">
              <CardTitle className="flex items-center gap-2"><FileText className="h-5 w-5 text-[#FF9900]" /> Report Preview ({SECTIONS.length} sections)</CardTitle>
              <div className="flex gap-2 flex-wrap">
                <Button variant="outline" size="sm" onClick={handleCopy}>{copied ? <CheckCircle2 className="h-4 w-4 text-green-500" /> : <Copy className="h-4 w-4" />} Copy</Button>
                <Button variant="outline" size="sm" onClick={handleDownloadMd}><Download className="h-4 w-4" /> Generate Submission Report (.md)</Button>
                <Button variant="outline" size="sm" onClick={handleDownload}><Download className="h-4 w-4" /> .json</Button>
                <Button variant="primary" size="sm" onClick={handleExportPdf}><Printer className="h-4 w-4" /> Export PDF</Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-1.5 mb-3">
              {SECTIONS.map((s) => <Badge key={s} variant="neutral" className="text-[9px]">{s}</Badge>)}
            </div>
            <pre className="rounded-md border border-slate-200 bg-[#0B1220] p-4 text-xs font-mono text-slate-200 overflow-x-auto max-h-[400px] overflow-y-auto">{report}</pre>
          </CardContent>
        </Card>

        <Card className="border-amber-200 bg-amber-50">
          <CardContent className="p-4">
            <div className="flex items-start gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-800 space-y-1">
                <p className="font-semibold">Before submitting</p>
                <p>Make sure you have: imported an inventory.json, recorded all 6 test results with real output, filled all required form fields, and saved cleanup evidence.</p>
                <p>Export PDF sets the document title to &lt;Name&gt;_EWB_VPC_Peering and uses the print stylesheet (A4). Save as PDF from the browser print dialog.</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Print-only report layout */}
      <div className="hidden print:block print-page">
        <h1 className="text-xl font-bold text-center mb-4">{docForm.projectTitle || PLAN.project.fullTitle}</h1>
        <p className="text-center text-xs text-slate-500 mb-6">{PLAN.project.course} · {PLAN.region} ({PLAN.regionName}) · {docForm.fullName || '—'} · {docForm.completionDate || '—'}</p>

        {renderSection('1. Title Page', <p>{docForm.projectTitle || PLAN.project.fullTitle}<br />Course: {PLAN.project.course}<br />Region: {PLAN.region} ({PLAN.regionName})<br />Tag: {PLAN.project.tagKey}={PLAN.project.tagValue}</p>)}
        {renderSection('2. Student Information', <><p>Name: {docForm.fullName || '—'}</p><p>Batch: {docForm.batch || '—'}</p><p>Completion Date: {docForm.completionDate || '—'}</p></>)}
        {renderSection('3. Project Summary', <p>VPC peering between VPC A ({PLAN.vpcs[0].cidr}) and VPC B ({PLAN.vpcs[1].cidr}) in {PLAN.regionName}. Bastion is the only public host; apps accessed via ProxyJump.</p>)}
        {renderSection('4. Region & Topology', <><p>Region: {PLAN.region} ({PLAN.regionName})</p><p>AZ: {PLAN.subnets[0].az}</p><p>Peering: same account, same region</p></>)}
        {renderSection('5. VPC Configuration', PLAN.vpcs.map((v) => <p key={v.name}>• {v.name}: {v.cidr} — {v.purpose}</p>))}
        {renderSection('6. Subnet Configuration', PLAN.subnets.map((s) => <p key={s.name}>• {s.name}: {s.cidr}, AZ {s.az}, mapPublicIp={String(s.mapPublicIpOnLaunch)}</p>))}
        {renderSection('7. Internet Gateway', PLAN.internetGateways.map((g) => <p key={g.name}>• {g.name}: {g.vpcName}, {g.purpose}</p>))}
        {renderSection('8. Route Tables', PLAN.routeTables.map((rt) => <p key={rt.name}>• {rt.name}: {rt.associatedSubnet} — {rt.routes.map((r) => `${r.destination}→${r.target}`).join(', ')}</p>))}
        {renderSection('9. Security Groups', PLAN.securityGroups.map((sg) => <p key={sg.name}>• {sg.name}: {sg.rules.filter((r) => r.direction === 'inbound').map((r) => `${r.protocol.toUpperCase()}/${r.fromPort} from ${r.source}`).join('; ')}</p>))}
        {renderSection('10. EC2 Instances', PLAN.instances.map((i) => <p key={i.name}>• {i.name}: {i.privateIp}, public={String(i.publicIp)}, {i.instanceType}</p>))}
        {renderSection('11. VPC Peering Connection', <><p>{PLAN.peering.name}: {PLAN.peering.requester} ↔ {PLAN.peering.accepter}</p><p>Status: {inventory?.peering?.statusCode || 'Evidence pending'}</p></>)}
        {renderSection('12. SSH Architecture', <><p>Bastion: {PLAN.sshConfig.hosts[0].alias} (public)</p><p>App-A: {PLAN.sshConfig.hosts[1].alias} (ProxyJump)</p><p>App-B: {PLAN.sshConfig.hosts[2].alias} (ProxyJump)</p></>)}
        {renderSection('13. Deployment Steps', PLAN.deploymentSteps.map((s) => <p key={s.id}>[{completedSteps[s.id] ? 'x' : ' '}] {s.id}. {s.name}</p>))}
        {renderSection('14. Deployment Status', <><p>Status: {deployStatus}</p><p>Phase: {phase}</p><p>Steps: {completedCount}/{PLAN.deploymentSteps.length}</p></>)}
        {renderSection('15. Security Validation', <><p>Pass: {securitySummary.pass}, Fail: {securitySummary.fail}, Unknown: {securitySummary.unknown}</p>{checks.map((c) => <p key={c.id}>[{c.result.toUpperCase()}] {c.name}: {c.explanation}</p>)}</>)}
        {renderSection('16. Connectivity Test Results', <><p>Overall: {connectivity.label}</p><p>Passed: {testList.filter((t) => t.status.startsWith('passed')).length}, Failed: {testList.filter((t) => t.status === 'failed').length}</p></>)}
        {renderSection('17. Test Details', testList.length === 0 ? <p>No tests recorded.</p> : testList.map((t) => <p key={t.id}>• {t.name}: {t.status} ({t.timestamp || 'N/A'}){t.parsedResult ? ` — ${t.parsedResult.received}/${t.parsedResult.transmitted}, ${t.parsedResult.loss}% loss` : ''}</p>))}
        {renderSection('18. Controlled Failure Evidence', tests['t6'] ? <p>{tests['t6'].status} — {tests['t6'].notes || 'No notes'}</p> : <p>Not recorded.</p>)}
        {renderSection('19. Infrastructure Inventory', inventory ? <><p>Generated: {inventory.generatedAt}, Phase: {inventory.phase}</p>{inventory.vpcs.map((v) => <p key={v.id}>• {v.name} ({v.id}): {v.cidr}</p>)}</> : <p>Not imported.</p>)}
        {renderSection('20. Cleanup Evidence', cleanupEvidence ? <p>Completed at {cleanupEvidence.timestamp}</p> : <p>Not recorded.</p>)}
        {renderSection('21. Learning Outcomes', <p>{docForm.learningOutcomes || 'Not filled.'}</p>)}
        {renderSection('22. Conclusion & Activity Log', <><p>{docForm.conclusion || 'Not filled.'}</p><p className="mt-2 font-semibold">Activity Log:</p>{activities.length === 0 ? <p>No activities.</p> : activities.slice(0, 10).map((a) => <p key={a.id}>• {new Date(a.timestamp).toLocaleString()}: {a.action}</p>)}</>)}
      </div>
    </div>
  );
}
