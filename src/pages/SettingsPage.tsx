import { useEffect, useState, type FormEvent } from 'react';
import { useApp } from '@/hooks/useApp';
import { PLAN } from '@/config/plan';
import type { DashboardSettings } from '@/types/inventory';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogTrigger } from '@/components/ui/Dialog';
import { toast } from 'sonner';
import { Settings, Trash2, Database, Activity, FlaskConical, FileText, RotateCcw, Info } from 'lucide-react';
import { Input, Label } from '@/components/ui/Input';
import { validateDashboardSettings } from '@/utils/settingsValidation';

export function SettingsPage() {
  const { inventory, activities, tests, completedSteps, docForm, cleanupEvidence, resetAll, clearActivities, clearTests, clearInventory, settings, updateSettings, setDemoMode } = useApp();
  const [draft, setDraft] = useState<DashboardSettings>(settings);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => setDraft(settings), [settings]);

  const handleReset = () => {
    resetAll();
    toast.success('All data has been reset');
  };

  const handleSaveSettings = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const validationError = validateDashboardSettings(draft);
    if (validationError) {
      setFormError(validationError);
      toast.error(validationError);
      return;
    }

    setFormError(null);
    updateSettings({
      ...draft,
      region: draft.region.trim(),
      profile: draft.profile.trim(),
      terraformPath: draft.terraformPath.trim(),
      adminCidr: draft.adminCidr.trim(),
    });
    if (draft.mode !== settings.mode) setDemoMode(draft.mode === 'demo');
    toast.success('Settings saved in this browser');
  };

  const stats = [
    { label: 'Inventory imported', value: inventory ? 'Yes' : 'No', icon: Database },
    { label: 'Activities logged', value: activities.length, icon: Activity },
    { label: 'Test results saved', value: Object.keys(tests).length, icon: FlaskConical },
    { label: 'Deployment steps checked', value: Object.values(completedSteps).filter(Boolean).length, icon: Activity },
    { label: 'Doc form fields filled', value: Object.values(docForm).filter((v) => v?.trim()).length, icon: FileText },
    { label: 'Cleanup evidence', value: cleanupEvidence ? 'Saved' : 'None', icon: FileText },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Settings</h1>
        <p className="mt-1 text-sm text-slate-500">Manage your local data. Everything is stored in your browser only – no data is sent to any server.</p>
      </div>

      <Card className="border-cyan-200 bg-cyan-50">
        <CardContent className="p-4">
          <div className="flex items-start gap-2">
            <Info className="h-5 w-5 text-cyan-600 shrink-0 mt-0.5" />
            <div className="text-xs text-cyan-900">
              <p className="font-semibold">Local-only storage</p>
              <p className="mt-0.5">Dashboard data is stored locally in browser storage; screenshots use IndexedDB and other dashboard data uses localStorage. Clearing browser data removes it. Export anything you need before resetting.</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Cloud & Terraform Settings</CardTitle>
          <CardDescription>Settings are stored locally in this browser. Live mode imports state data; this browser does not execute AWS commands.</CardDescription>
        </CardHeader>
        <CardContent>
        <form className="space-y-4" onSubmit={handleSaveSettings}>
          <label className="flex items-start gap-3 rounded-md border border-slate-200 p-3 cursor-pointer">
            <input type="checkbox" checked={draft.mode === 'demo'} onChange={(event) => setDraft((current) => ({ ...current, mode: event.target.checked ? 'demo' : 'live' }))} className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#FF9900] focus:ring-[#FF9900]" />
            <span>
              <span className="block text-sm font-medium text-slate-800">Demo Live State</span>
              <span className="mt-0.5 block text-xs text-slate-500">Use an offline sample topology, clearly marked as demo data. Turn off to import live Terraform/AWS state.</span>
            </span>
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <div><Label htmlFor="aws-region">AWS Region</Label><Input id="aws-region" value={draft.region} onChange={(event) => setDraft((current) => ({ ...current, region: event.target.value }))} placeholder="ap-south-1" aria-invalid={Boolean(formError?.includes('region'))} className="mt-1" /></div>
            <div><Label htmlFor="aws-profile">AWS CLI Profile</Label><Input id="aws-profile" value={draft.profile} onChange={(event) => setDraft((current) => ({ ...current, profile: event.target.value }))} placeholder="default" className="mt-1" /></div>
            <div><Label htmlFor="tf-path">Terraform Working Directory</Label><Input id="tf-path" value={draft.terraformPath} onChange={(event) => setDraft((current) => ({ ...current, terraformPath: event.target.value }))} placeholder="infrastructure/terraform" className="mt-1 font-mono" /></div>
            <div><Label htmlFor="admin-cidr">Admin SSH CIDR</Label><Input id="admin-cidr" value={draft.adminCidr} onChange={(event) => setDraft((current) => ({ ...current, adminCidr: event.target.value }))} placeholder="203.0.113.10/32" aria-invalid={Boolean(formError?.includes('CIDR'))} className="mt-1 font-mono" /></div>
          </div>
          {formError && <p className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">{formError}</p>}
          <div className="flex items-center justify-between gap-3">
            <Badge variant={draft.mode === 'demo' ? 'warning' : 'info'}>{draft.mode === 'demo' ? 'Simulated Demo Mode' : 'Live AWS/State Mode'}</Badge>
            <Button type="submit" variant="primary" size="sm">Save settings</Button>
          </div>
          <p className="text-[11px] text-slate-500">For live sync, run AWS CLI or SDK locally and import its JSON response. Never paste credentials or private keys here.</p>
        </form>
        </CardContent>
      </Card>

      {/* Data overview */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Database className="h-5 w-5 text-[#FF9900]" /> Data Overview</CardTitle>
          <CardDescription>What is currently stored in this browser</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {stats.map((s) => {
              const Icon = s.icon;
              return (
                <div key={s.label} className="rounded-md border border-slate-200 p-3">
                  <Icon className="h-4 w-4 text-slate-400 mb-1.5" />
                  <p className="text-xs text-slate-500">{s.label}</p>
                  <p className="text-sm font-semibold text-slate-900 mt-0.5">{s.value}</p>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Section reset actions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm flex items-center gap-2"><Database className="h-4 w-4" /> Inventory</CardTitle>
            <CardDescription>Clear the imported inventory.json</CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="outline" size="sm" onClick={() => { clearInventory(); toast.success('Inventory cleared'); }} disabled={!inventory}>
              <Trash2 className="h-3.5 w-3.5" /> Clear inventory
            </Button>
            {inventory && <div className="mt-2"><Badge variant="success">Imported</Badge></div>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm flex items-center gap-2"><Activity className="h-4 w-4" /> Activity Log</CardTitle>
            <CardDescription>Clear all recorded activities</CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="outline" size="sm" onClick={() => { clearActivities(); toast.success('Activity log cleared'); }} disabled={activities.length === 0}>
              <Trash2 className="h-3.5 w-3.5" /> Clear activities
            </Button>
            {activities.length > 0 && <p className="mt-2 text-xs text-slate-500">{activities.length} entries</p>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm flex items-center gap-2"><FlaskConical className="h-4 w-4" /> Test Results</CardTitle>
            <CardDescription>Clear all saved test results</CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="outline" size="sm" onClick={() => { clearTests(); toast.success('Test results cleared'); }} disabled={Object.keys(tests).length === 0}>
              <Trash2 className="h-3.5 w-3.5" /> Clear tests
            </Button>
            {Object.keys(tests).length > 0 && <p className="mt-2 text-xs text-slate-500">{Object.keys(tests).length} tests</p>}
          </CardContent>
        </Card>
      </div>

      {/* Danger zone */}
      <Card className="border-red-200">
        <CardHeader className="bg-red-50 rounded-t-lg">
          <CardTitle className="text-sm flex items-center gap-2 text-red-800"><RotateCcw className="h-4 w-4" /> Reset Everything</CardTitle>
          <CardDescription className="text-red-700">This removes all stored data and cannot be undone</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800">
            <p className="font-semibold mb-1">This will delete:</p>
            <ul className="space-y-0.5">
              <li>• Imported inventory and all retrieved IDs/states</li>
              <li>• All test results and parsed output</li>
              <li>• All deployment step checkboxes</li>
              <li>• Documentation form fields</li>
              <li>• Cleanup evidence</li>
              <li>• Activity log</li>
            </ul>
          </div>
          <Dialog>
            <DialogTrigger asChild>
              <Button variant="danger" size="sm">
                <Trash2 className="h-4 w-4" /> Reset all data
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Reset all data?</DialogTitle>
                <DialogDescription>
                  This permanently removes everything stored in this browser for the VPC Peering Dashboard. Export your report first if you need it. This action cannot be undone.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <DialogTrigger asChild>
                  <Button variant="outline" size="sm">Cancel</Button>
                </DialogTrigger>
                <Button variant="danger" size="sm" onClick={handleReset}>
                  <Trash2 className="h-4 w-4" /> Yes, reset everything
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </CardContent>
      </Card>

      {/* About */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm flex items-center gap-2"><Settings className="h-4 w-4" /> About</CardTitle>
        </CardHeader>
        <CardContent className="text-xs text-slate-500 space-y-1">
          <p><span className="font-medium text-slate-700">Project:</span> {PLAN.project.name}</p>
          <p><span className="font-medium text-slate-700">Tag:</span> {PLAN.project.tagKey}={PLAN.project.tagValue}</p>
          <p><span className="font-medium text-slate-700">Region:</span> {PLAN.region} ({PLAN.regionName})</p>
          <p><span className="font-medium text-slate-700">Data storage:</span> Browser localStorage and IndexedDB (no backend)</p>
        </CardContent>
      </Card>
    </div>
  );
}
