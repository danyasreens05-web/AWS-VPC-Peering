import type { DashboardSettings } from '@/types/inventory';

export const STORAGE_KEYS = {
  inventory: 'ewb-inventory',
  steps: 'ewb-steps',
  activities: 'ewb-activities',
  tests: 'ewb-tests',
  docForm: 'ewb-docform',
  cleanup: 'ewb-cleanup',
  settings: 'ewb-settings',
  stepOutputs: 'ewb-step-outputs',
  misconfiguration: 'ewb-misconfiguration',
};

export const DEFAULT_SETTINGS: DashboardSettings = {
  region: 'ap-south-1',
  profile: 'default',
  terraformPath: 'infrastructure/terraform',
  adminCidr: '',
  mode: 'demo',
};

export function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function saveToStorage(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Browser storage can be full or unavailable.
  }
}

export function removeDashboardStorage(): void {
  try {
    Object.values(STORAGE_KEYS).forEach((key) => localStorage.removeItem(key));
    localStorage.removeItem('ewb-diagnostic-progress');
  } catch {
    // Browser storage can be unavailable.
  }
}
