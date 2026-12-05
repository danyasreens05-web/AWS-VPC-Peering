import { createContext, useContext } from 'react';
import type { Inventory, ActivityLogEntry, TestRecord, DocumentationFormData, CleanupEvidence, DashboardSettings } from '@/types/inventory';

export type Misconfiguration = 'none' | 'missing-return-route' | 'open-bastion-ssh';

export interface AppContextValue {
  inventory: Inventory | null;
  importInventory: (text: string) => { success: boolean; error?: string };
  clearInventory: () => void;
  loadSampleTerraformState: () => void;
  clearDashboardState: () => void;
  misconfiguration: Misconfiguration;
  setMisconfiguration: (value: Misconfiguration) => void;
  settings: DashboardSettings;
  updateSettings: (updates: Partial<DashboardSettings>) => void;
  setDemoMode: (enabled: boolean) => void;
  completedSteps: Record<number, boolean>;
  toggleStep: (id: number) => void;
  stepOutputs: Record<number, string>;
  setStepOutput: (id: number, output: string) => void;
  activities: ActivityLogEntry[];
  logActivity: (action: string, detail: string) => void;
  clearActivities: () => void;
  tests: Record<string, TestRecord>;
  updateTest: (id: string, updates: Partial<TestRecord>) => void;
  clearTests: () => void;
  screenshotMigrationError: string | null;
  retryScreenshotMigration: () => Promise<void>;
  docForm: DocumentationFormData;
  updateDocForm: (updates: Partial<DocumentationFormData>) => void;
  cleanupEvidence: CleanupEvidence | null;
  setCleanupEvidence: (evidence: CleanupEvidence | null) => void;
  resetAll: () => void;
}

export const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used within AppProvider');
  return context;
}
