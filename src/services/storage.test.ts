import { beforeEach, describe, expect, it, vi } from 'vitest';

const indexedDb = vi.hoisted(() => ({
  values: new Map<string, unknown>(),
  failWrites: false,
}));

vi.mock('idb-keyval', () => ({
  get: async (key: string) => indexedDb.values.get(key),
  set: async (key: string, value: unknown) => {
    if (indexedDb.failWrites) throw new Error('IndexedDB unavailable');
    indexedDb.values.set(key, value);
  },
  del: async (key: string) => { indexedDb.values.delete(key); },
  keys: async () => [...indexedDb.values.keys()],
}));

import { getScreenshot, migrateLegacyScreenshots } from '@/services/storage';

describe('screenshot storage migration', () => {
  beforeEach(() => {
    indexedDb.values.clear();
    indexedDb.failWrites = false;
  });

  it('moves legacy data URLs into IndexedDB-backed blob storage', async () => {
    await migrateLegacyScreenshots([{ id: 'legacy-shot', dataUrl: 'data:text/plain,legacy-screenshot' }]);

    expect(await (await getScreenshot('legacy-shot'))?.text()).toBe('legacy-screenshot');
  });

  it('preserves an existing screenshot and reports storage failures', async () => {
    indexedDb.values.set('screenshot:existing-shot', new Blob(['existing']));
    await migrateLegacyScreenshots([{ id: 'existing-shot', dataUrl: 'data:text/plain,replacement' }]);
    expect(await (await getScreenshot('existing-shot'))?.text()).toBe('existing');

    indexedDb.failWrites = true;
    await expect(migrateLegacyScreenshots([{ id: 'new-shot', dataUrl: 'data:text/plain,new' }]))
      .rejects.toThrow('IndexedDB unavailable');
  });
});
