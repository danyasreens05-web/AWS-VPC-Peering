import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from 'react';
import type { Inventory, ActivityLogEntry, TestRecord, DocumentationFormData, CleanupEvidence } from '@/types/inventory';
import { validateInventoryJson } from '@/services/inventory';
import { containsSecrets } from '@/utils/validate';

interface AppContextValue {
  // Inventory
  inventory: Inventory | null;
  importInventory: (text: string) => { success: boolean; error?: string };
  clearInventory: () => void;

  // Deployment step checkboxes
  completedSteps: Record<number, boolean>;
  toggleStep: (id: number) => void;

  // Activity log
  activities: ActivityLogEntry[];
  logActivity: (action: string, detail: string) => void;
  clearActivities: () => void;

  // Test records
  tests: Record<string, TestRecord>;
  updateTest: (id: string, updates: Partial<TestRecord>) => void;
  clearTests: () => void;

  // Documentation form
  docForm: DocumentationFormData;
  updateDocForm: (updates: Partial<DocumentationFormData>) => void;

  // Cleanup evidence
  cleanupEvidence: CleanupEvidence | null;
  setCleanupEvidence: (evidence: CleanupEvidence | null) => void;

  // Reset
  resetAll: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const STORAGE_KEYS = {
  inventory: 'ewb-inventory',
  steps: 'ewb-steps',
  activities: 'ewb-activities',
  tests: 'ewb-tests',
  docForm: 'ewb-docform',
  cleanup: 'ewb-cleanup',
};

function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function saveToStorage(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage full or unavailable
  }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [inventory, setInventory] = useState<Inventory | null>(() => loadFromStorage(STORAGE_KEYS.inventory, null));
  const [completedSteps, setCompletedSteps] = useState<Record<number, boolean>>(() => loadFromStorage(STORAGE_KEYS.steps, {}));
  const [activities, setActivities] = useState<ActivityLogEntry[]>(() => loadFromStorage(STORAGE_KEYS.activities, []));
  const [tests, setTests] = useState<Record<string, TestRecord>>(() => loadFromStorage(STORAGE_KEYS.tests, {}));
  const [docForm, setDocForm] = useState<DocumentationFormData>(() => loadFromStorage(STORAGE_KEYS.docForm, {
    fullName: '', batch: '', projectTitle: 'AWS VPC Peering – Connect Two VPCs and Prove Private Connectivity',
    region: 'ap-south-1', completionDate: '', learningOutcomes: '', conclusion: '',
  }));
  const [cleanupEvidence, setCleanupEvidenceState] = useState<CleanupEvidence | null>(() => loadFromStorage(STORAGE_KEYS.cleanup, null));

  useEffect(() => { saveToStorage(STORAGE_KEYS.inventory, inventory); }, [inventory]);
  useEffect(() => { saveToStorage(STORAGE_KEYS.steps, completedSteps); }, [completedSteps]);
  useEffect(() => { saveToStorage(STORAGE_KEYS.activities, activities); }, [activities]);
  useEffect(() => { saveToStorage(STORAGE_KEYS.tests, tests); }, [tests]);
  useEffect(() => { saveToStorage(STORAGE_KEYS.docForm, docForm); }, [docForm]);
  useEffect(() => { saveToStorage(STORAGE_KEYS.cleanup, cleanupEvidence); }, [cleanupEvidence]);

  const logActivity = useCallback((action: string, detail: string) => {
    setActivities((prev) => [{ id: crypto.randomUUID(), action, detail, timestamp: new Date().toISOString() }, ...prev].slice(0, 50));
  }, []);

  const importInventory = useCallback((text: string): { success: boolean; error?: string } => {
    if (containsSecrets(text)) {
      return { success: false, error: 'Security: The pasted text appears to contain a private key or AWS credentials. This has been blocked.' };
    }
    const result = validateInventoryJson(text);
    if (!result.valid) {
      return { success: false, error: result.error };
    }
    setInventory(result.data!);
    logActivity('Imported inventory', `Phase: ${result.data!.phase}, generated at ${result.data!.generatedAt}`);
    return { success: true };
  }, [logActivity]);

  const clearInventory = useCallback(() => {
    setInventory(null);
    logActivity('Cleared inventory', 'Imported data removed.');
  }, [logActivity]);

  const toggleStep = useCallback((id: number) => {
    setCompletedSteps((prev) => ({ ...prev, [id]: !prev[id] }));
    logActivity('Toggled deployment step', `Step ${id} ${completedSteps[id] ? 'unchecked' : 'checked'}`);
  }, [completedSteps, logActivity]);

  const updateTest = useCallback((id: string, updates: Partial<TestRecord>) => {
    setTests((prev) => ({
      ...prev,
      [id]: { ...prev[id], id, name: prev[id]?.name || id, status: 'not-run', location: '', actualOutput: '', timestamp: null, screenshotIds: [], screenshotDataUrls: [], notes: '', ...updates } as TestRecord,
    }));
  }, []);

  const clearTests = useCallback(() => setTests({}), []);

  const updateDocForm = useCallback((updates: Partial<DocumentationFormData>) => {
    setDocForm((prev) => ({ ...prev, ...updates }));
  }, []);

  const setCleanupEvidence = useCallback((evidence: CleanupEvidence | null) => {
    setCleanupEvidenceState(evidence);
    if (evidence) logActivity('Saved cleanup evidence', `At ${evidence.timestamp}`);
  }, [logActivity]);

  const clearActivities = useCallback(() => setActivities([]), []);

  const resetAll = useCallback(() => {
    setInventory(null);
    setCompletedSteps({});
    setActivities([]);
    setTests({});
    setDocForm({ fullName: '', batch: '', projectTitle: 'AWS VPC Peering – Connect Two VPCs and Prove Private Connectivity', region: 'ap-south-1', completionDate: '', learningOutcomes: '', conclusion: '' });
    setCleanupEvidenceState(null);
    Object.values(STORAGE_KEYS).forEach((k) => localStorage.removeItem(k));
  }, []);

  return (
    <AppContext.Provider value={{
      inventory, importInventory, clearInventory,
      completedSteps, toggleStep,
      activities, logActivity, clearActivities,
      tests, updateTest, clearTests,
      docForm, updateDocForm,
      cleanupEvidence, setCleanupEvidence,
      resetAll,
    }}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
