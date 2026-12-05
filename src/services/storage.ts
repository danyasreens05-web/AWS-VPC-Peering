import { get, set, del, keys } from 'idb-keyval';

const SCREENSHOT_PREFIX = 'screenshot:';

export interface LegacyScreenshot {
  id: string;
  dataUrl: string;
}

export async function saveScreenshot(id: string, blob: Blob): Promise<void> {
  await set(SCREENSHOT_PREFIX + id, blob);
}

export async function getScreenshot(id: string): Promise<Blob | undefined> {
  return await get(SCREENSHOT_PREFIX + id);
}

export async function deleteScreenshot(id: string): Promise<void> {
  await del(SCREENSHOT_PREFIX + id);
}

export async function getAllScreenshotIds(): Promise<string[]> {
  const allKeys = await keys();
  return allKeys.filter((k) => String(k).startsWith(SCREENSHOT_PREFIX)).map((k) => String(k).substring(SCREENSHOT_PREFIX.length));
}

export async function migrateLegacyScreenshots(screenshots: LegacyScreenshot[]): Promise<void> {
  for (const screenshot of screenshots) {
    if (await getScreenshot(screenshot.id)) continue;
    await saveScreenshot(screenshot.id, await dataUrlToBlob(screenshot.dataUrl));
  }
}

export async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const res = await fetch(dataUrl);
  return await res.blob();
}
