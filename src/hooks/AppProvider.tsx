import { useCallback, useMemo, type ReactNode } from 'react';
import type { Inventory, ActivityLogEntry, TestRecord, DocumentationFormData, CleanupEvidence, DashboardSettings } from '@/types/inventory';
import { parseInfrastructureJson, createDemoInventory, createSampleTerraformStateJson } from '@/services/stateParser';
import { containsSecrets } from '@/utils/validate';
import { AppContext, type Misconfiguration } from '@/hooks/appContext';
import { useLegacyScreenshotMigration } from '@/hooks/useLegacyScreenshotMigration';
import { usePersistentState } from '@/hooks/usePersistentState';
import { DEFAULT_SETTINGS, removeDashboardStorage, STORAGE_KEYS } from '@/services/appStorage';

const PLAN_STEPS_UP_TO_PEERING = [1, 2, 3, 4, 5, 6];

export function AppProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = usePersistentState(STORAGE_KEYS.settings, DEFAULT_SETTINGS);
  const [storedInventory, setStoredInventory] = usePersistentState<Inventory | null>(
    STORAGE_KEYS.inventory,
    settings.mode === 'demo' ? createDemoInventory() : null,
  );
  const [misconfiguration, setMisconfigurationState] = usePersistentState<Misconfiguration>(STORAGE_KEYS.misconfiguration, 'none');
  const [completedSteps, setCompletedSteps] = usePersistentState<Record<number, boolean>>(STORAGE_KEYS.steps, {});
  const [activities, setActivities] = usePersistentState<ActivityLogEntry[]>(STORAGE_KEYS.activities, []);
  const [tests, setTests] = usePersistentState<Record<string, TestRecord>>(STORAGE_KEYS.tests, {});
  const { error: screenshotMigrationError, retry: retryScreenshotMigration } = useLegacyScreenshotMigration(tests, setTests);
  const [docForm, setDocForm] = usePersistentState<DocumentationFormData>(STORAGE_KEYS.docForm, {
    fullName: '', batch: '', projectTitle: 'AWS VPC Peering – Connect Two VPCs and Prove Private Connectivity',
    region: 'ap-south-1', completionDate: '', learningOutcomes: '', conclusion: '',
  });
  const [cleanupEvidence, setCleanupEvidenceState] = usePersistentState<CleanupEvidence | null>(STORAGE_KEYS.cleanup, null);
  const [stepOutputs, setStepOutputs] = usePersistentState<Record<number, string>>(STORAGE_KEYS.stepOutputs, {});

  const logActivity = useCallback((action: string, detail: string) => {
    setActivities((prev) => [{ id: crypto.randomUUID(), action, detail, timestamp: new Date().toISOString() }, ...prev].slice(0, 50));
  }, [setActivities]);

  const inventory = useMemo(() => {
    if (!storedInventory || misconfiguration === 'none') return storedInventory;
    const simulated: Inventory = {
      ...storedInventory,
      routeTables: storedInventory.routeTables.map((table) => ({
        ...table,
        routes: misconfiguration === 'missing-return-route' && table.name === 'ewb-rt-b-private'
          ? table.routes.filter((route) => route.destination !== '10.10.0.0/16')
          : table.routes,
      })),
      securityGroups: storedInventory.securityGroups.map((group) => {
        if (misconfiguration !== 'open-bastion-ssh' || group.name !== 'ewb-sg-bastion') return group;
        return {
          ...group,
          rules: [...group.rules, {
            direction: 'inbound' as const,
            protocol: 'tcp',
            fromPort: 22,
            toPort: 22,
            source: '0.0.0.0/0',
            description: 'Simulated unsafe SSH rule',
          }],
        };
      }),
    };
    return simulated;
  }, [storedInventory, misconfiguration]);

  const importInventory = useCallback((text: string): { success: boolean; error?: string } => {
    if (containsSecrets(text)) {
      return { success: false, error: 'Security: The pasted text appears to contain a private key or AWS credentials. This has been blocked.' };
    }
    try {
      const imported = parseInfrastructureJson(text);
      setStoredInventory(imported);
      setMisconfigurationState('none');
      setSettings((prev) => ({ ...prev, mode: 'live' }));
      logActivity('Imported infrastructure state', `${imported.vpcs.length} VPCs, ${imported.instances.length} instances, region ${imported.region}`);
      return { success: true };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Unable to parse infrastructure data.' };
    }
  }, [logActivity, setMisconfigurationState, setSettings, setStoredInventory]);

  const clearInventory = useCallback(() => {
    setStoredInventory(null);
    setMisconfigurationState('none');
    logActivity('Cleared inventory', 'Imported data removed.');
  }, [logActivity, setMisconfigurationState, setStoredInventory]);

  const loadSampleTerraformState = useCallback(() => {
    const sample = parseInfrastructureJson(createSampleTerraformStateJson(settings.adminCidr || undefined));
    sample.sample = true;
    setStoredInventory(sample);
    setMisconfigurationState('none');
    setSettings((prev) => ({ ...prev, mode: 'demo' }));
    setCompletedSteps(Object.fromEntries(PLAN_STEPS_UP_TO_PEERING.map((id) => [id, true])));
    logActivity('Loaded sample terraform.tfstate', 'Peering-active EWB topology loaded; 2 VPCs, 3 EC2 instances, 3 route tables, and 3 security groups.');
  }, [logActivity, settings.adminCidr, setCompletedSteps, setMisconfigurationState, setSettings, setStoredInventory]);

  const clearDashboardState = useCallback(() => {
    setStoredInventory(null);
    setMisconfigurationState('none');
    setCompletedSteps({});
    setStepOutputs({});
    setTests({});
    setSettings((prev) => ({ ...prev, mode: 'live' }));
    logActivity('Reset dashboard state', 'Inventory, deployment progress, and test outputs cleared. Ready at Phase 1: Prerequisites.');
  }, [logActivity, setCompletedSteps, setMisconfigurationState, setSettings, setStepOutputs, setStoredInventory, setTests]);

  const setMisconfiguration = useCallback((value: Misconfiguration) => {
    setMisconfigurationState(value);
    if (value !== 'none') {
      logActivity('Simulated misconfiguration', value === 'missing-return-route' ? 'Removed the b-private return route to trigger route and connectivity failures.' : 'Opened bastion SSH to 0.0.0.0/0 to trigger a security failure.');
    } else {
      logActivity('Cleared simulated misconfiguration', 'Restored the imported inventory without simulated changes.');
    }
  }, [logActivity, setMisconfigurationState]);

  const toggleStep = useCallback((id: number) => {
    setCompletedSteps((prev) => ({ ...prev, [id]: !prev[id] }));
    logActivity('Toggled deployment step', `Step ${id} ${completedSteps[id] ? 'unchecked' : 'checked'}`);
  }, [completedSteps, logActivity, setCompletedSteps]);

  const setStepOutput = useCallback((id: number, output: string) => {
    setStepOutputs((prev) => ({ ...prev, [id]: output }));
  }, [setStepOutputs]);

  const updateSettings = useCallback((updates: Partial<DashboardSettings>) => {
    setSettings((prev) => ({ ...prev, ...updates }));
  }, [setSettings]);

  const setDemoMode = useCallback((enabled: boolean) => {
    setSettings((prev) => ({ ...prev, mode: enabled ? 'demo' : 'live' }));
    if (enabled) {
      const demo = createDemoInventory();
      setStoredInventory(demo);
      setMisconfigurationState('none');
      logActivity('Enabled Demo Live State', 'Loaded a clearly-marked sample topology for offline testing.');
    } else {
      setStoredInventory((prev) => prev?.sample ? null : prev);
      setMisconfigurationState('none');
      logActivity('Enabled Live AWS/State Mode', 'Import Terraform state/output or AWS SDK describe responses to populate live inventory.');
    }
  }, [logActivity, setMisconfigurationState, setSettings, setStoredInventory]);

  const updateTest = useCallback((id: string, updates: Partial<TestRecord>) => {
    setTests((prev) => ({
      ...prev,
      [id]: { ...prev[id], id, name: prev[id]?.name || id, status: 'not-run', location: '', actualOutput: '', timestamp: null, screenshotIds: [], screenshotDataUrls: [], notes: '', ...updates } as TestRecord,
    }));
    if (updates.status && updates.status !== 'not-run') {
      logActivity('Network test completed', `${id}: ${updates.status}`);
    }
  }, [logActivity, setTests]);

  const clearTests = useCallback(() => setTests({}), [setTests]);

  const updateDocForm = useCallback((updates: Partial<DocumentationFormData>) => {
    setDocForm((prev) => ({ ...prev, ...updates }));
  }, [setDocForm]);

  const setCleanupEvidence = useCallback((evidence: CleanupEvidence | null) => {
    setCleanupEvidenceState(evidence);
    if (evidence) logActivity('Saved cleanup evidence', `At ${evidence.timestamp}`);
  }, [logActivity, setCleanupEvidenceState]);

  const clearActivities = useCallback(() => setActivities([]), [setActivities]);

  const resetAll = useCallback(() => {
    setStoredInventory(null);
    setMisconfigurationState('none');
    setCompletedSteps({});
    setStepOutputs({});
    setActivities([]);
    setTests({});
    setSettings({ ...DEFAULT_SETTINGS, mode: 'live' });
    setDocForm({ fullName: '', batch: '', projectTitle: 'AWS VPC Peering – Connect Two VPCs and Prove Private Connectivity', region: 'ap-south-1', completionDate: '', learningOutcomes: '', conclusion: '' });
    setCleanupEvidenceState(null);
    removeDashboardStorage();
  }, [setActivities, setCleanupEvidenceState, setCompletedSteps, setDocForm, setMisconfigurationState, setSettings, setStepOutputs, setStoredInventory, setTests]);

  return (
    <AppContext.Provider value={{
      inventory, importInventory, clearInventory,
      loadSampleTerraformState, clearDashboardState, misconfiguration, setMisconfiguration,
      settings, updateSettings, setDemoMode,
      completedSteps, toggleStep, stepOutputs, setStepOutput,
      activities, logActivity, clearActivities,
      tests, updateTest, clearTests,
      screenshotMigrationError, retryScreenshotMigration,
      docForm, updateDocForm,
      cleanupEvidence, setCleanupEvidence,
      resetAll,
    }}>
      {children}
    </AppContext.Provider>
  );
}
