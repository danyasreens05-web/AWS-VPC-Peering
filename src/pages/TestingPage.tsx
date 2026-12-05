import { useState, useRef, useEffect, useMemo } from 'react';
import { useApp } from '@/hooks/useApp';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Textarea, Label } from '@/components/ui/Input';
import { CodeBlock } from '@/components/ui/CodeBlock';
import { canConfirmManualResult, evaluatePingOutput } from '@/services/testEvaluation';
import { hasSshSuccessEvidence, simulateConnectivity } from '@/services/connectivitySimulation';
import { deleteScreenshot, getScreenshot, saveScreenshot } from '@/services/storage';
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
  'simulated': { variant: 'warning', label: 'Simulated — not evidence', icon: FlaskConical, badge: 'bg-amber-100 text-amber-900 border border-amber-300' },
};

function isSshError(output: string): boolean {
  return /permission denied|connection timed out|could not resolve|refused|operation timed out/i.test(output);
}

export function TestingPage() {
  const { inventory, settings, tests, updateTest, clearTests, logActivity, screenshotMigrationError, retryScreenshotMigration } = useApp();
  const [activeId, setActiveId] = useState<string>('t2');
  const fileRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const [screenshotPreviews, setScreenshotPreviews] = useState<string[]>([]);
  const [screenshotReadError, setScreenshotReadError] = useState<string | null>(null);

  const activeTest = TESTS.find((t) => t.id === activeId)!;
  const record = useMemo<TestRecord>(() => tests[activeId] || {
    id: activeId, name: activeTest.name, status: 'not-run', location: activeTest.location,
    actualOutput: '', timestamp: null, screenshotIds: [], screenshotDataUrls: [], notes: '',
  }, [activeTest, activeId, tests]);

  useEffect(() => {
    let cancelled = false;
    const objectUrls: string[] = [];
    setScreenshotPreviews([]);
    const loadPreviews = async () => {
      try {
        const ids = record.screenshotIds || [];
        const legacyUrls = record.screenshotDataUrls || [];
        const previews = await Promise.all(Array.from({ length: Math.max(ids.length, legacyUrls.length) }, async (_, index) => {
          const blob = ids[index] ? await getScreenshot(ids[index]) : undefined;
          if (blob) {
            const objectUrl = URL.createObjectURL(blob);
            objectUrls.push(objectUrl);
            return objectUrl;
          }
          return legacyUrls[index] || '';
        }));
        if (!cancelled) {
          setScreenshotPreviews(previews);
          setScreenshotReadError(null);
        }
      } catch (error) {
        const detail = error instanceof Error ? ` ${error.message}` : '';
        if (!cancelled) {
          setScreenshotReadError(`Saved screenshots could not be loaded from browser storage.${detail}`);
          toast.error('Screenshot loading failed. Your saved test records have not been changed.');
        }
      }
    };
    void loadPreviews();
    return () => {
      cancelled = true;
      objectUrls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [activeId, record.screenshotDataUrls, record.screenshotIds]);

  const parseOutput = () => {
    const output = record.actualOutput;
    if (!output.trim()) {
      toast.error('Paste output first');
      return;
    }

    if (activeTest.isBaseline) {
      if (isSshError(output)) {
        updateTest(activeId, { status: 'failed', timestamp: new Date().toISOString() });
        toast.error('SSH or connection error — baseline test did not run. Not a pass.');
        return;
      }
      const assessment = evaluatePingOutput(output, 'baseline-isolation');
      if (assessment.result === 'pass') {
        updateTest(activeId, { status: 'passed-automated', parsedResult: assessment.parsed, timestamp: new Date().toISOString() });
        toast.success('100% packet loss detected. Baseline test passed.');
      } else {
        updateTest(activeId, { status: 'failed', parsedResult: assessment.parsed || undefined, timestamp: new Date().toISOString() });
        toast.error('Expected 100% packet loss for baseline. Marked as failed.');
      }
    } else if (activeTest.category === 'ping') {
      if (isSshError(output)) {
        updateTest(activeId, { status: 'failed', timestamp: new Date().toISOString() });
        toast.error('SSH or connection error — test did not run. Not a pass.');
        return;
      }
      const assessment = evaluatePingOutput(output, 'connectivity');
      if (assessment.result === 'pass') {
        updateTest(activeId, { status: 'passed-automated', parsedResult: assessment.parsed, timestamp: new Date().toISOString() });
        toast.success(`${assessment.parsed.received}/${assessment.parsed.transmitted} received, 0% loss. Marked as passed (automated).`);
      } else {
        updateTest(activeId, { status: 'failed', parsedResult: assessment.parsed || undefined, timestamp: new Date().toISOString() });
        toast.error(`${assessment.parsed ? assessment.parsed.loss + '% loss' : 'Could not parse'}. Marked as failed.`);
      }
    } else if (activeTest.category === 'ssh') {
      const looksOk = hasSshSuccessEvidence(output);
      const status: TestStatus = looksOk ? 'passed-automated' : 'failed';
      updateTest(activeId, { status, timestamp: new Date().toISOString() });
      toast[looksOk ? 'success' : 'error'](looksOk ? 'Remote host evidence detected. Marked as passed (automated).' : 'No successful remote-host evidence found. Confirm manually only if you verified the SSH session.');
    } else if (activeTest.category === 'isolation') {
      const clean = output.trim() === '' || output.trim() === 'None' || /^None$/i.test(output.trim());
      const status: TestStatus = clean ? 'passed-automated' : 'failed';
      updateTest(activeId, { status, timestamp: new Date().toISOString() });
      toast[clean ? 'success' : 'error'](clean ? 'No public IPs found. Marked as passed.' : 'Public IP(s) found. Marked as failed.');
    }
  };

  const handleScreenshotUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const input = e.target;
    const newIds: string[] = [];
    try {
      for (const file of Array.from(files)) {
        if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
          throw new Error(`${file.name} is not a PNG, JPEG, or WebP image.`);
        }
        if (file.size > 10 * 1024 * 1024) {
          throw new Error(`${file.name} exceeds the 10 MB per-image limit.`);
        }
        const id = crypto.randomUUID();
        await saveScreenshot(id, file);
        newIds.push(id);
      }
      updateTest(activeId, {
        screenshotIds: [...(record.screenshotIds || []), ...newIds],
        screenshotDataUrls: record.screenshotDataUrls || [],
      });
      toast.success(`${newIds.length} screenshot(s) saved in browser storage`);
    } catch (error) {
      let cleanupFailed = false;
      try {
        await Promise.all(newIds.map((id) => deleteScreenshot(id)));
      } catch {
        cleanupFailed = true;
      }
      const detail = error instanceof Error ? error.message : 'Screenshot storage failed.';
      toast.error(`${detail}${cleanupFailed ? ' Some temporary screenshot data could not be removed.' : ' No screenshot was attached.'}`);
    } finally {
      input.value = '';
    }
  };

  const removeScreenshot = async (idx: number) => {
    const ids = [...(record.screenshotIds || [])];
    const urls = [...(record.screenshotDataUrls || [])];
    try {
      if (ids[idx]) await deleteScreenshot(ids[idx]);
    } catch (error) {
      toast.error(error instanceof Error ? `Screenshot could not be removed from browser storage: ${error.message}` : 'Screenshot could not be removed from browser storage.');
      return;
    }
    ids.splice(idx, 1);
    urls.splice(idx, 1);
    updateTest(activeId, { screenshotIds: ids, screenshotDataUrls: urls });
  };

  const resetActiveTest = async () => {
    try {
      await Promise.all((record.screenshotIds || []).map((id) => deleteScreenshot(id)));
      updateTest(activeId, { status: 'not-run', actualOutput: '', parsedResult: undefined, timestamp: null, notes: '', screenshotIds: [], screenshotDataUrls: [] });
    } catch (error) {
      toast.error(error instanceof Error ? `Screenshots could not be removed: ${error.message}` : 'Screenshots could not be removed. Test data was kept.');
    }
  };

  const clearAllTestResults = async () => {
    try {
      const screenshotIds = [...new Set(Object.values(tests).flatMap((test) => test.screenshotIds || []))];
      await Promise.all(screenshotIds.map((id) => deleteScreenshot(id)));
      clearTests();
      toast.success('All test results and screenshots cleared');
    } catch (error) {
      toast.error(error instanceof Error ? `Test records were kept because screenshot cleanup failed: ${error.message}` : 'Test records were kept because screenshot cleanup failed.');
    }
  };

  const runConnectivitySimulation = (stage: 'baseline' | 'peering') => {
    const baseline = stage === 'baseline';
    const timestamp = new Date().toISOString();
    const simulation = simulateConnectivity(inventory, stage, settings.adminCidr);
    const id = baseline ? 't1' : 't2';
    updateTest(id, {
      actualOutput: simulation.output,
      status: 'simulated',
      simulationOutcome: simulation.outcome,
      timestamp,
      location: 'Simulated ProxyJump from bastion through App-A',
      parsedResult: simulation.transmitted === undefined || simulation.received === undefined || simulation.loss === undefined
        ? undefined
        : { transmitted: simulation.transmitted, received: simulation.received, loss: simulation.loss },
    });
    if (!baseline) {
      updateTest('t3', {
        actualOutput: simulation.reverseOutput || simulation.output,
        status: 'simulated',
        simulationOutcome: simulation.outcome,
        timestamp,
        location: 'Simulated reverse connectivity from App-B',
        parsedResult: simulation.transmitted === undefined || simulation.received === undefined || simulation.loss === undefined
          ? undefined
          : { transmitted: simulation.transmitted, received: simulation.received, loss: simulation.loss },
      });
    }
    logActivity('Network test simulation completed', `${baseline ? 'Stage 1 baseline' : 'Stage 2 peering'} simulation outcome: ${simulation.outcome}. No live evidence was recorded.`);
    toast.info(`${baseline ? 'Baseline' : 'Post-peering'} simulation recorded (${simulation.outcome}); this is not live evidence.`);
  };

  const confirmManualResult = () => {
    if (!canConfirmManualResult(record.actualOutput)) {
      toast.error('Paste real terminal output first. Simulated output cannot be manually confirmed as evidence.');
      return;
    }
    updateTest(activeId, { status: 'passed-manual', simulationOutcome: undefined, timestamp: new Date().toISOString() });
    toast.success('Manual confirmation recorded separately from automated validation.');
  };

  const passedCount = Object.values(tests).filter((t) => t.status === 'passed-manual' || t.status === 'passed-automated').length;
  const failedCount = Object.values(tests).filter((t) => t.status === 'failed').length;
  const autoCount = Object.values(tests).filter((t) => t.status === 'passed-automated').length;
  const manualCount = Object.values(tests).filter((t) => t.status === 'passed-manual').length;
  const simulatedCount = Object.values(tests).filter((t) => t.status === 'simulated').length;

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
          <Badge variant="warning">{simulatedCount} simulated · not evidence</Badge>
          <Button variant="ghost" size="sm" onClick={() => void clearAllTestResults()}>
            <Trash2 className="h-3.5 w-3.5" /> Clear all
          </Button>
        </div>
      </div>

      {screenshotMigrationError && (
        <div className="flex items-start justify-between gap-3 rounded-md border border-red-300 bg-red-50 p-3 text-xs text-red-900" role="alert">
          <p>{screenshotMigrationError} The original localStorage data is retained. Retry after enabling browser storage.</p>
          <Button variant="outline" size="sm" onClick={() => void retryScreenshotMigration()}>Retry migration</Button>
        </div>
      )}
      {screenshotReadError && <p className="rounded-md border border-red-300 bg-red-50 p-3 text-xs text-red-900" role="alert">{screenshotReadError}</p>}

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

      <div>
        <h2 className="text-lg font-semibold text-slate-900">Run stage simulations</h2>
        <p className="mt-1 text-sm text-slate-600">Compare baseline isolation with post-peering behavior using the current imported inventory.</p>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Stage 1 Baseline Test (Before Peering)</CardTitle>
            <CardDescription>Simulate the isolated VPC result or run the displayed commands in your own terminal and paste the output.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <CodeBlock code={"ssh -J ewb-bastion ewb-app-a 'ping -c 4 10.20.1.10'\nssh -J ewb-bastion ewb-app-a 'curl --connect-timeout 3 http://10.20.1.10'\nssh -J ewb-bastion ewb-app-a 'traceroute -m 5 10.20.1.10'"} label="Baseline command set" />
            <Button size="sm" variant="outline" onClick={() => runConnectivitySimulation('baseline')}>Run baseline simulation</Button>
            {tests.t1?.actualOutput && <pre className="max-h-40 overflow-auto whitespace-pre-wrap rounded-md bg-slate-950 p-3 text-[10px] text-amber-200">{tests.t1.actualOutput}</pre>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Stage 2 Peering Test (After Peering)</CardTitle>
            <CardDescription>Tests ping, HTTP, and route path across the private peering connection.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <CodeBlock code={"ssh -J ewb-bastion ewb-app-a 'ping -c 4 10.20.1.10'\nssh -J ewb-bastion ewb-app-a 'curl --connect-timeout 3 http://10.20.1.10'\nssh -J ewb-bastion ewb-app-a 'traceroute -m 5 10.20.1.10'"} label="Peering command set" />
            <Button size="sm" variant="primary" onClick={() => runConnectivitySimulation('peering')}>Run peering simulation</Button>
            {tests.t2?.actualOutput && <pre className="max-h-40 overflow-auto whitespace-pre-wrap rounded-md bg-slate-950 p-3 text-[10px] text-amber-200">{tests.t2.actualOutput}</pre>}
          </CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader><CardTitle>Isolation Proof Comparison</CardTitle></CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-md border border-amber-200 bg-amber-50 p-4">
            <p className="text-xs font-semibold text-amber-900">Baseline — Before Peering</p>
            <p className="mt-1 text-sm font-bold text-amber-800">
              {tests.t1?.status === 'simulated'
                ? `Simulated outcome: ${tests.t1.simulationOutcome || 'unknown'} · not live evidence`
                : tests.t1?.parsedResult
                  ? `${tests.t1.parsedResult.loss}% packet loss · ${tests.t1.status === 'passed-automated' ? 'automated evidence' : 'recorded output'}`
                  : 'No test evidence recorded'}
            </p>
          </div>
          <div className="rounded-md border border-green-200 bg-green-50 p-4">
            <p className="text-xs font-semibold text-green-900">Post-Peering — Private Path</p>
            <p className="mt-1 text-sm font-bold text-green-800">
              {tests.t2?.status === 'simulated'
                ? `Simulated outcome: ${tests.t2.simulationOutcome || 'unknown'} · not live evidence`
                : tests.t2?.parsedResult
                  ? `${tests.t2.parsedResult.loss}% packet loss · recorded output`
                  : 'No test evidence recorded'}
            </p>
          </div>
        </CardContent>
      </Card>

      <div>
        <h2 className="text-lg font-semibold text-slate-900">Record terminal evidence</h2>
        <p className="mt-1 text-sm text-slate-600">Select a test, paste actual output, and choose automated parsing or a separate manual confirmation.</p>
      </div>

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
                      <MetaIcon className="h-2.5 w-2.5" /> {meta.label}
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
          {record.status === 'simulated' && (
            <p className="rounded-md border border-amber-300 bg-amber-50 p-2 text-xs font-medium text-amber-900">
              Simulated outcome: {record.simulationOutcome || 'unknown'}. This is not live test evidence and is not counted as a pass.
            </p>
          )}

          {/* Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary" size="sm" onClick={parseOutput} disabled={!record.actualOutput.trim()}>
              <CheckCircle2 className="h-4 w-4" /> Parse output
            </Button>
            <Button variant="outline" size="sm" onClick={confirmManualResult}>
              <User className="h-3.5 w-3.5" /> Confirm success manually
            </Button>
            <Button variant="outline" size="sm" onClick={() => updateTest(activeId, { status: 'failed', timestamp: new Date().toISOString() })}>
              <XCircle className="h-4 w-4" /> Mark failed
            </Button>
            <Button variant="ghost" size="sm" onClick={() => void resetActiveTest()}>
              Reset this test
            </Button>
          </div>
          <p className="text-xs text-slate-500">Manual confirmation requires non-simulated terminal output and is recorded separately from automated validation.</p>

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
              {screenshotPreviews.length > 0 && (
                <span className="text-xs text-slate-500">{screenshotPreviews.length} attached</span>
              )}
            </div>
            {screenshotPreviews.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {screenshotPreviews.map((url, idx) => (
                  <div key={idx} className="group relative rounded-md border border-slate-200 overflow-hidden">
                    {url ? <img src={url} alt={`Screenshot ${idx + 1}`} className="w-full h-24 object-cover" /> : <p className="p-3 text-xs text-slate-600">Screenshot preview unavailable</p>}
                    <button
                      onClick={() => void removeScreenshot(idx)}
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
                    {((r?.screenshotIds?.length || 0) > 0 || (r?.screenshotDataUrls?.length || 0) > 0) && <Badge variant="info" className="text-[9px]">{Math.max(r?.screenshotIds?.length || 0, r?.screenshotDataUrls?.length || 0)} screenshot(s)</Badge>}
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
