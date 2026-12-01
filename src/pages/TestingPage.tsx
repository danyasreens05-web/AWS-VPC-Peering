import { useState, useRef } from 'react';
import { useApp } from '@/hooks/useApp';
import { PLAN } from '@/config/plan';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Textarea, Label, Input } from '@/components/ui/Input';
import { CodeBlock } from '@/components/ui/CodeBlock';
import { parsePingOutput } from '@/utils/validate';
import { toast } from 'sonner';
import {
  FlaskConical, ArrowRight, ArrowLeft, Terminal, CheckCircle2, XCircle,
  Clock, Trash2, Upload, X, ShieldCheck, Zap, User, Cpu,
} from 'lucide-react';
import type { TestStatus, TestRecord } from '@/types/inventory';

interface TestDef {
  id: string;
  name: string;
  description: string;
  expected: string;
  command: string;
  location: string;
  category: 'ping' | 'ssh' | 'isolation';
  icon: typeof ArrowRight;
  isBaseline?: boolean;
}

const TESTS: TestDef[] = [
  {
    id: 't1',
    name: 'T1: Baseline (no peering)',
    description: 'From App-A, ping App-B before peering is established. Should fail with 100% packet loss.',
    expected: '100% packet loss — no route to VPC B yet.',
    command: 'ssh ewb-app-a\nping -c 4 10.20.1.10',
    location: 'ewb-app-a (via bastion ProxyJump)',
    category: 'ping',
    icon: ArrowRight,
    isBaseline: true,
  },
  {
    id: 't2',
    name: 'T2: Forward Ping (App-A → App-B)',
    description: 'After peering is active, ping App-B from App-A. ICMP travels through the peering connection.',
    expected: '4 packets transmitted, 4 received, 0% packet loss.',
    command: 'ssh ewb-app-a\nping -c 4 10.20.1.10',
    location: 'ewb-app-a (via bastion ProxyJump)',
    category: 'ping',
    icon: ArrowRight,
  },
  {
    id: 't3',
    name: 'T3: Reverse Ping (App-B → App-A)',
    description: 'After peering is active, ping App-A from App-B. Proves the return route works.',
    expected: '4 packets transmitted, 4 received, 0% packet loss.',
    command: 'ssh ewb-app-b\nping -c 4 10.10.2.10',
    location: 'ewb-app-b (via bastion ProxyJump)',
    category: 'ping',
    icon: ArrowLeft,
  },
  {
    id: 't4',
    name: 'T4: Private SSH via Bastion',
    description: 'SSH to App-B through the bastion using ProxyJump. Proves the public route to the bastion plus peering route both work.',
    expected: 'SSH session opens on App-B without error.',
    command: 'ssh ewb-app-b\nhostname',
    location: 'ewb-app-b (via bastion ProxyJump)',
    category: 'ssh',
    icon: Terminal,
  },
  {
    id: 't5',
    name: 'T5: Isolation Check',
    description: 'Verify App-A and App-B have no public IP addresses. Private instances must never be internet-reachable.',
    expected: 'No PublicIpAddress on App-A or App-B.',
    command: 'aws ec2 describe-instances --filters "Name=tag:Project,Values=EWB-VPC-Peering" \\\n  --query \'Reservations[].Instances[?PublicIpAddress!=null].[Tags[?Key==`Name`].Value|[0],PublicIpAddress]\' \\\n  --output text',
    location: 'Student laptop (AWS CLI)',
    category: 'isolation',
    icon: ShieldCheck,
  },
  {
    id: 't6',
    name: 'T6: Controlled Failure',
    description: 'Remove the App-B ICMP rule, forward ping fails (100% loss), restore it, forward ping passes again. Run via controlled-failure.sh.',
    expected: 'Remove → 100% loss. Restore → 4 received, 0% loss.',
    command: './controlled-failure.sh remove\n# ... forward ping fails ...\n./controlled-failure.sh restore\n# ... forward ping passes ...',
    location: 'Student laptop (terminal)',
    category: 'ping',
    icon: Zap,
  },
];

const STATUS_META: Record<TestStatus, {
  variant: 'neutral' | 'success' | 'warning' | 'danger';
  label: string;
  icon: typeof Clock;
  badge: string;
}> = {
  'not-run': { variant: 'neutral', label: 'Not Run', icon: Clock, badge: 'bg-slate-100 text-slate-600' },
  'passed-manual': { variant: 'success', label: 'Passed (Manual)', icon: User, badge: 'bg-blue-100 text-blue-800 border border-blue-200' },
  'passed-automated': { variant: 'success', label: 'Passed (Auto)', icon: Cpu, badge: 'bg-green-100 text-green-800 border border-green-200' },
  'failed': { variant: 'danger', label: 'Failed', icon: XCircle, badge: 'bg-red-100 text-red-800 border border-red-200' },
};

function isBaselinePass(output: string): boolean {
  return /packets transmitted.*received.*100%.*packet loss/i.test(output);
}

function isPingPass(output: string): boolean {
  return /4 received/i.test(output) && /0% packet loss/i.test(output);
}

function isSshError(output: string): boolean {
  return /permission denied|connection timed out|could not resolve|refused|operation timed out/i.test(output);
}

export function TestingPage() {
  const { tests, updateTest, clearTests } = useApp();
  const [activeId, setActiveId] = useState<string>('t2');
  const fileRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const activeTest = TESTS.find((t) => t.id === activeId)!;
  const record: TestRecord = tests[activeId] || {
    id: activeId, name: activeTest.name, status: 'not-run', location: activeTest.location,
    actualOutput: '', timestamp: null, screenshotIds: [], screenshotDataUrls: [], notes: '',
  };

  const parseOutput = () => {
    const output = record.actualOutput;
    if (!output.trim()) {
      toast.error('Paste output first');
      return;
    }

    const parsed = parsePingOutput(output);

    if (activeTest.isBaseline) {
      if (isSshError(output)) {
        updateTest(activeId, { status: 'failed', timestamp: new Date().toISOString() });
        toast.error('SSH or connection error — baseline test did not run. Not a pass.');
        return;
      }
      if (isBaselinePass(output)) {
        updateTest(activeId, { status: 'passed-automated', parsedResult: parsed || undefined, timestamp: new Date().toISOString() });
        toast.success('100% packet loss detected. Baseline test passed.');
      } else {
        updateTest(activeId, { status: 'failed', parsedResult: parsed || undefined, timestamp: new Date().toISOString() });
        toast.error('Expected 100% packet loss for baseline. Marked as failed.');
      }
    } else if (activeTest.category === 'ping') {
      if (isSshError(output)) {
        updateTest(activeId, { status: 'failed', timestamp: new Date().toISOString() });
        toast.error('SSH or connection error — test did not run. Not a pass.');
        return;
      }
      if (parsed && parsed.loss === 0 && parsed.received > 0) {
        updateTest(activeId, { status: 'passed-automated', parsedResult: parsed, timestamp: new Date().toISOString() });
        toast.success(`${parsed.received}/${parsed.transmitted} received, 0% loss. Marked as passed (automated).`);
      } else {
        updateTest(activeId, { status: 'failed', parsedResult: parsed || undefined, timestamp: new Date().toISOString() });
        toast.error(`${parsed ? parsed.loss + '% loss' : 'Could not parse'}. Marked as failed.`);
      }
    } else if (activeTest.category === 'ssh') {
      const looksOk = output.includes('$') || output.includes('ec2-user') || output.toLowerCase().includes('logged in');
      const status: TestStatus = looksOk ? 'passed-manual' : 'failed';
      updateTest(activeId, { status, timestamp: new Date().toISOString() });
      toast[looksOk ? 'success' : 'error'](looksOk ? 'Output looks like a successful SSH session. Marked as passed (manual).' : 'Could not confirm SSH success. Marked as failed.');
    } else if (activeTest.category === 'isolation') {
      const clean = output.trim() === '' || output.trim() === 'None' || /^None$/i.test(output.trim());
      const status: TestStatus = clean ? 'passed-automated' : 'failed';
      updateTest(activeId, { status, timestamp: new Date().toISOString() });
      toast[clean ? 'success' : 'error'](clean ? 'No public IPs found. Marked as passed.' : 'Public IP(s) found. Marked as failed.');
    }
  };

  const handleScreenshotUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const newIds: string[] = [];
    const newUrls: string[] = [];
    Array.from(files).forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        const url = reader.result as string;
        const id = crypto.randomUUID();
        newIds.push(id);
        newUrls.push(url);
        if (newIds.length === files.length) {
          updateTest(activeId, {
            screenshotIds: [...(record.screenshotIds || []), ...newIds],
            screenshotDataUrls: [...(record.screenshotDataUrls || []), ...newUrls],
          });
          toast.success(`${newIds.length} screenshot(s) attached`);
        }
      };
      reader.readAsDataURL(file);
    });
    e.target.value = '';
  };

  const removeScreenshot = (idx: number) => {
    const ids = [...(record.screenshotIds || [])];
    const urls = [...(record.screenshotDataUrls || [])];
    ids.splice(idx, 1);
    urls.splice(idx, 1);
    updateTest(activeId, { screenshotIds: ids, screenshotDataUrls: urls });
  };

  const passedCount = Object.values(tests).filter((t) => t.status === 'passed-manual' || t.status === 'passed-automated').length;
  const failedCount = Object.values(tests).filter((t) => t.status === 'failed').length;
  const autoCount = Object.values(tests).filter((t) => t.status === 'passed-automated').length;
  const manualCount = Object.values(tests).filter((t) => t.status === 'passed-manual').length;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Network Testing Lab</h1>
          <p className="mt-1 text-sm text-slate-500">Six connectivity tests. Paste real terminal output, parse automatically, attach screenshots as evidence.</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Badge variant="success">{passedCount} passed</Badge>
          <Badge variant="danger">{failedCount} failed</Badge>
          <Badge variant="info">{autoCount} auto</Badge>
          <Badge variant="neutral">{manualCount} manual</Badge>
          <Button variant="ghost" size="sm" onClick={() => { clearTests(); toast.success('All test results cleared'); }}>
            <Trash2 className="h-3.5 w-3.5" /> Clear all
          </Button>
        </div>
      </div>

      <Card className="border-cyan-200 bg-cyan-50">
        <CardContent className="p-4">
          <div className="flex items-start gap-2">
            <FlaskConical className="h-5 w-5 text-cyan-600 shrink-0 mt-0.5" />
            <div className="text-xs text-cyan-900 space-y-1">
              <p className="font-semibold">How to use this lab</p>
              <p>1. Run the command on your laptop (after deploying with the Deployment Center).</p>
              <p>2. Copy the terminal output and paste it into the text area.</p>
              <p>3. Click "Parse output" — the app reads ping statistics automatically and marks pass/fail.</p>
              <p>4. Attach screenshots as visual evidence. Manual passes are blue; automated passes are green.</p>
              <p className="text-amber-700">A timeout or SSH error is NEVER a pass for the baseline test. The ping must run and report 100% loss.</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Test selector — 6 cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {TESTS.map((t) => {
          const r = tests[t.id];
          const meta = r ? STATUS_META[r.status] : STATUS_META['not-run'];
          const Icon = t.icon;
          const active = t.id === activeId;
          return (
            <button
              key={t.id}
              onClick={() => setActiveId(t.id)}
              className={`text-left rounded-lg border p-3 transition-all ${active ? 'border-[#FF9900] ring-2 ring-[#FF9900]/20 bg-white' : 'border-slate-200 bg-white hover:border-slate-300'}`}
            >
              <div className="flex items-center justify-between mb-1.5">
                <Icon className={`h-4 w-4 ${t.category === 'ssh' ? 'text-[#14213D]' : t.category === 'isolation' ? 'text-green-600' : t.id === 't3' ? 'text-purple-500' : t.id === 't6' ? 'text-amber-500' : 'text-[#FF9900]'}`} />
                {r && r.status !== 'not-run' ? (() => {
                  const MetaIcon = meta.icon;
                  return (
                    <span className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[8px] font-medium ${meta.badge}`}>
                      <MetaIcon className="h-2.5 w-2.5" /> {r.status === 'passed-automated' ? 'Auto' : r.status === 'passed-manual' ? 'Manual' : r.status === 'failed' ? 'Fail' : ''}
                    </span>
                  );
                })() : (
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-slate-100 px-1.5 py-0.5 text-[8px] font-medium text-slate-400">
                    <Clock className="h-2.5 w-2.5" /> Pending
                  </span>
                )}
              </div>
              <p className="text-[11px] font-semibold text-slate-900 leading-tight">{t.name}</p>
            </button>
          );
        })}
      </div>

      {/* Active test detail */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            {(() => { const TitleIcon = activeTest.icon; return <TitleIcon className="h-5 w-5 text-[#FF9900]" />; })()}
            {activeTest.name}
          </CardTitle>
          <CardDescription>{activeTest.description}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Location */}
          <div>
            <p className="text-xs font-semibold text-slate-700 mb-1">Location</p>
            <p className="text-xs text-slate-600 rounded-md bg-slate-50 p-2.5">{activeTest.location}</p>
          </div>

          {/* Command */}
          <div>
            <p className="text-xs font-semibold text-slate-700 mb-1.5 flex items-center gap-1.5"><Terminal className="h-3.5 w-3.5" /> Command</p>
            <CodeBlock code={activeTest.command} label={`Test ${activeTest.id}`} />
          </div>

          {/* Expected */}
          <div>
            <p className="text-xs font-semibold text-slate-700 mb-1">Expected result</p>
            <p className="text-xs text-slate-500 rounded-md bg-slate-50 p-2.5">{activeTest.expected}</p>
          </div>

          {/* Actual output */}
          <div>
            <Label htmlFor="output" className="mb-1.5 block">Paste your actual terminal output here</Label>
            <Textarea
              id="output"
              value={record.actualOutput}
              onChange={(e) => updateTest(activeId, { actualOutput: e.target.value })}
              placeholder="Paste the output of the command..."
              className="min-h-[160px] font-mono text-xs"
            />
          </div>

          {/* Parsed result */}
          {record.parsedResult && (
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-md border border-slate-200 p-3 text-center">
                <p className="text-xs text-slate-500">Transmitted</p>
                <p className="text-xl font-bold text-slate-900">{record.parsedResult.transmitted}</p>
              </div>
              <div className="rounded-md border border-slate-200 p-3 text-center">
                <p className="text-xs text-slate-500">Received</p>
                <p className="text-xl font-bold text-slate-900">{record.parsedResult.received}</p>
              </div>
              <div className="rounded-md border border-slate-200 p-3 text-center">
                <p className="text-xs text-slate-500">Packet Loss</p>
                <p className={`text-xl font-bold ${record.parsedResult.loss === 0 ? 'text-green-600' : 'text-red-600'}`}>{record.parsedResult.loss}%</p>
              </div>
            </div>
          )}

          {/* Status + timestamp */}
          {record.status !== 'not-run' && (() => {
            const meta = STATUS_META[record.status];
            const Icon = meta.icon;
            return (
              <div className="flex items-center gap-3 flex-wrap">
                <Badge variant={meta.variant}>
                  <Icon className="h-3 w-3" />
                  {meta.label}
                </Badge>
                {record.timestamp && <span className="text-[11px] text-slate-400">Recorded: {new Date(record.timestamp).toLocaleString()}</span>}
              </div>
            );
          })()}

          {/* Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary" size="sm" onClick={parseOutput} disabled={!record.actualOutput.trim()}>
              <CheckCircle2 className="h-4 w-4" /> Parse output
            </Button>
            <Button variant="outline" size="sm" onClick={() => updateTest(activeId, { status: 'passed-manual', timestamp: new Date().toISOString() })}>
              <User className="h-3.5 w-3.5" /> Mark passed (manual)
            </Button>
            <Button variant="outline" size="sm" onClick={() => updateTest(activeId, { status: 'failed', timestamp: new Date().toISOString() })}>
              <XCircle className="h-4 w-4" /> Mark failed
            </Button>
            <Button variant="ghost" size="sm" onClick={() => updateTest(activeId, { status: 'not-run', actualOutput: '', parsedResult: undefined, timestamp: null, notes: '', screenshotIds: [], screenshotDataUrls: [] })}>
              Reset this test
            </Button>
          </div>

          {/* Screenshots */}
          <div>
            <Label className="mb-1.5 block">Screenshot evidence</Label>
            <div className="flex items-center gap-2 mb-2">
              <input
                ref={(el) => { fileRefs.current[activeId] = el; }}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                multiple
                onChange={handleScreenshotUpload}
                className="hidden"
                aria-label="Upload screenshots"
              />
              <Button variant="outline" size="sm" onClick={() => fileRefs.current[activeId]?.click()}>
                <Upload className="h-3.5 w-3.5" /> Upload screenshot(s)
              </Button>
              {(record.screenshotDataUrls?.length || 0) > 0 && (
                <span className="text-xs text-slate-500">{record.screenshotDataUrls.length} attached</span>
              )}
            </div>
            {(record.screenshotDataUrls?.length || 0) > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {record.screenshotDataUrls.map((url, idx) => (
                  <div key={idx} className="group relative rounded-md border border-slate-200 overflow-hidden">
                    <img src={url} alt={`Screenshot ${idx + 1}`} className="w-full h-24 object-cover" />
                    <button
                      onClick={() => removeScreenshot(idx)}
                      className="absolute top-1 right-1 rounded-full bg-black/60 p-0.5 text-white opacity-0 group-hover:opacity-100 transition-opacity"
                      aria-label="Remove screenshot"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Notes */}
          <div>
            <Label htmlFor="notes" className="mb-1.5 block">Notes (optional)</Label>
            <Textarea
              id="notes"
              value={record.notes}
              onChange={(e) => updateTest(activeId, { notes: e.target.value })}
              placeholder="Add observations, anomalies, or context for your report..."
              className="min-h-[80px]"
            />
          </div>
        </CardContent>
      </Card>

      {/* Summary table */}
      <Card>
        <CardHeader><CardTitle>Test Summary</CardTitle></CardHeader>
        <CardContent>
          <div className="space-y-2">
            {TESTS.map((t) => {
              const r = tests[t.id];
              const meta = r ? STATUS_META[r.status] : STATUS_META['not-run'];
              const StatusIcon = meta.icon;
              return (
                <div key={t.id} className="flex items-center justify-between rounded-md border border-slate-200 p-3">
                  <div className="flex items-center gap-3">
                    <StatusIcon className={`h-4 w-4 ${meta.variant === 'success' ? (r?.status === 'passed-automated' ? 'text-green-500' : 'text-blue-500') : meta.variant === 'danger' ? 'text-red-500' : 'text-slate-300'}`} />
                    <div>
                      <p className="text-sm font-medium text-slate-900">{t.name}</p>
                      <p className="text-xs text-slate-500">{t.expected}</p>
                      {r?.timestamp && <p className="text-[10px] text-slate-400 mt-0.5">{new Date(r.timestamp).toLocaleString()}</p>}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {(r?.screenshotDataUrls?.length || 0) > 0 && <Badge variant="info" className="text-[9px]">{r!.screenshotDataUrls.length} screenshot(s)</Badge>}
                    <Badge variant={meta.variant}>{meta.label}</Badge>
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <Card className="border-amber-200 bg-amber-50">
        <CardContent className="p-4">
          <p className="text-xs text-amber-800">
            Tip: For the baseline test (T1), run it <strong>before</strong> enabling peering. After peering is active,
            the baseline test will pass instead of fail. Capture evidence in order: T1 (pre-peering) → T2, T3, T4, T5 (post-peering) → T6 (controlled failure).
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
