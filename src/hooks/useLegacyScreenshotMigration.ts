import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import type { TestRecord } from '@/types/inventory';
import { migrateLegacyScreenshots } from '@/services/storage';

type TestCollection = Record<string, TestRecord>;

export function useLegacyScreenshotMigration(
  tests: TestCollection,
  setTests: Dispatch<SetStateAction<TestCollection>>,
) {
  const [error, setError] = useState<string | null>(null);
  const migrationInProgress = useRef(false);

  const migrate = useCallback(async (sourceTests: TestCollection) => {
    if (migrationInProgress.current) return;
    const hasUnlinkedScreenshot = Object.values(sourceTests).some((test) =>
      (test.screenshotDataUrls || []).some((dataUrl, index) => dataUrl && !test.screenshotIds?.[index]),
    );
    if (hasUnlinkedScreenshot) {
      setError('Some saved screenshots could not be matched to their records. Their original localStorage copies are preserved.');
      return;
    }

    const records = Object.values(sourceTests).flatMap((test) => {
      const urls = test.screenshotDataUrls || [];
      return urls.flatMap((dataUrl, index) => {
        const id = test.screenshotIds?.[index];
        return dataUrl && id ? [{ id, dataUrl }] : [];
      });
    });
    if (records.length === 0) {
      setError(null);
      return;
    }

    migrationInProgress.current = true;
    try {
      await migrateLegacyScreenshots(records);
      setTests((current) => {
        const next = { ...current };
        let changed = false;
        for (const migrated of Object.values(sourceTests)) {
          const currentTest = next[migrated.id];
          if (
            currentTest &&
            JSON.stringify(currentTest.screenshotIds) === JSON.stringify(migrated.screenshotIds) &&
            JSON.stringify(currentTest.screenshotDataUrls) === JSON.stringify(migrated.screenshotDataUrls)
          ) {
            next[migrated.id] = { ...currentTest, screenshotDataUrls: [] };
            changed = true;
          }
        }
        return changed ? next : current;
      });
      setError(null);
    } catch (migrationError) {
      const detail = migrationError instanceof Error ? ` ${migrationError.message}` : '';
      setError(`Existing screenshots could not be moved to browser storage. Their original localStorage copies are preserved.${detail}`);
    } finally {
      migrationInProgress.current = false;
    }
  }, [setTests]);

  const initialTests = useRef(tests);
  useEffect(() => {
    void migrate(initialTests.current);
  }, [migrate]);

  const retry = useCallback(async () => {
    await migrate(tests);
  }, [migrate, tests]);

  return { error, retry };
}
