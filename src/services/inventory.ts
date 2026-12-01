import type { Inventory } from '@/types/inventory';

export function validateInventoryJson(text: string): { valid: boolean; error?: string; data?: Inventory } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (e) {
    return { valid: false, error: 'Invalid JSON: ' + (e as Error).message };
  }

  const obj = parsed as Record<string, unknown>;
  if (!obj || typeof obj !== 'object') {
    return { valid: false, error: 'Top-level value is not an object.' };
  }

  if (obj.schemaVersion !== 1) {
    return { valid: false, error: `schemaVersion must be 1, got ${String(obj.schemaVersion)}` };
  }

  if (typeof obj.generatedAt !== 'string') {
    return { valid: false, error: 'generatedAt must be an ISO string.' };
  }

  if (typeof obj.region !== 'string') {
    return { valid: false, error: 'region must be a string.' };
  }

  if (obj.phase !== 'base' && obj.phase !== 'peering') {
    return { valid: false, error: `phase must be "base" or "peering", got ${String(obj.phase)}` };
  }

  const requiredArrays: Array<keyof Inventory> = ['vpcs', 'subnets', 'internetGateways', 'routeTables', 'securityGroups', 'instances'];
  for (const key of requiredArrays) {
    if (!Array.isArray(obj[key])) {
      return { valid: false, error: `${key} must be an array.` };
    }
  }

  return { valid: true, data: parsed as Inventory };
}

export function downloadJson(data: unknown, filename: string): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  triggerDownload(blob, filename);
}

export function downloadCsv(rows: Record<string, string | number | null | undefined>[], filename: string, headers?: string[]): void {
  if (rows.length === 0) {
    triggerDownload(new Blob([''], { type: 'text/csv' }), filename);
    return;
  }
  const cols = headers || Object.keys(rows[0]);
  const escapeCell = (val: string | number | null | undefined) => {
    const s = val === null || val === undefined ? '' : String(val);
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  };
  const csv = [cols.join(','), ...rows.map((r) => cols.map((c) => escapeCell(r[c])).join(','))].join('\n');
  triggerDownload(new Blob([csv], { type: 'text/csv' }), filename);
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
