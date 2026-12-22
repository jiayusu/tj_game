import { LocalAsset, StoryProject } from '../types/story';

/**
 * Asset storage helpers.
 *
 * Uploaded images are written to `<project root>/media/` through the dev/preview
 * server and the project only keeps a relative path (`media/xxx.png`). Older
 * projects may still carry an inline `dataUrl`; both shapes are supported here so
 * a project can be opened on a machine that has no media server (static build).
 */

/** Resolvable URL for an asset record (or '' when there is nothing to show). */
export function assetSrc(asset: Pick<LocalAsset, 'path' | 'dataUrl'> | undefined): string {
  if (!asset) return '';
  if (asset.path) return `/${asset.path.replace(/^\/+/, '')}`;
  return asset.dataUrl ?? '';
}

export interface UploadedAssetFile {
  path: string;
  mimeType: string;
  size: number;
}

/** True when the editor is talking to a server that can store files on disk. */
export async function canStoreAssetFiles(): Promise<boolean> {
  try {
    const res = await fetch('/api/asset?probe=1', { method: 'GET' });
    // 405 means the endpoint exists but GET is not allowed -> server is present.
    return res.status === 405 || res.status === 200;
  } catch {
    return false;
  }
}

/**
 * Uploads a file to `media/` and returns its relative path.
 * Returns null when no file API is available (e.g. static hosting).
 */
export async function uploadAssetFile(file: File): Promise<UploadedAssetFile | null> {
  try {
    const res = await fetch(`/api/asset?name=${encodeURIComponent(file.name)}`, {
      method: 'POST',
      headers: { 'Content-Type': file.type || 'application/octet-stream' },
      body: file,
    });
    if (!res.ok) return null;
    const payload = await res.json().catch(() => null);
    if (!payload || payload.ok === false || typeof payload.path !== 'string') return null;
    return {
      path: payload.path,
      mimeType: payload.mimeType || file.type || 'image/png',
      size: typeof payload.size === 'number' ? payload.size : file.size,
    };
  } catch {
    return null;
  }
}

/** Best-effort removal of the backing file when an asset record is deleted. */
export function deleteAssetFile(asset: Pick<LocalAsset, 'path'> | undefined): void {
  if (!asset?.path) return;
  void fetch(`/api/asset?path=${encodeURIComponent(asset.path)}`, {
    method: 'DELETE',
  }).catch(() => {
    // the file may already be gone / read-only: the record removal still wins
  });
}

/** Reads a file as a data URL — only used as the offline fallback path. */
export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/** Fetches an asset URL and returns it as a data URL (used by the HTML exporter). */
export async function urlToDataUrl(url: string): Promise<string | null> {
  if (!url) return null;
  if (url.startsWith('data:')) return url;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

/** data: URL -> File, used when migrating inline assets into media/ files. */
function dataUrlToFile(dataUrl: string, name: string, mimeType: string): File | null {
  try {
    const [head, payload] = dataUrl.split(',');
    if (!payload) return null;
    const isBase64 = /;base64/i.test(head);
    const binary = isBase64 ? atob(payload) : decodeURIComponent(payload);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new File([bytes], name, { type: mimeType });
  } catch {
    return null;
  }
}

/**
 * Moves inline (dataUrl) assets of an imported project into media/ files.
 * Projects exported before the file-based storage existed stay usable, but this
 * keeps the on-disk project JSON small from the first save on.
 */
export async function migrateInlineAssetsToFiles(
  project: StoryProject
): Promise<{ project: StoryProject; migrated: number; failed: number }> {
  const entries = Object.entries(project.localAssets ?? {});
  const inline = entries.filter(([, a]) => a.dataUrl && !a.path);
  if (inline.length === 0) return { project, migrated: 0, failed: 0 };

  const nextAssets = { ...project.localAssets };
  let migrated = 0;
  let failed = 0;

  for (const [id, asset] of inline) {
    const ext = (asset.mimeType || 'image/png').split('/')[1]?.replace('jpeg', 'jpg') || 'png';
    const file = dataUrlToFile(asset.dataUrl!, `${asset.name || 'asset'}.${ext}`, asset.mimeType);
    const uploaded = file ? await uploadAssetFile(file) : null;
    if (!uploaded) {
      failed += 1;
      continue;
    }
    const { dataUrl: _drop, ...rest } = asset;
    void _drop;
    nextAssets[id] = { ...rest, path: uploaded.path, size: uploaded.size, mimeType: uploaded.mimeType };
    migrated += 1;
  }

  return { project: { ...project, localAssets: nextAssets }, migrated, failed };
}

/**
 * Produces a portable copy of the project: every asset is inlined as a data URL
 * and the `path` is dropped, so the exported .zato-branch.json carries its images
 * and can be opened on another machine.
 */
export async function inlineProjectAssets(project: StoryProject): Promise<StoryProject> {
  const nextAssets = { ...project.localAssets };
  await Promise.all(
    Object.entries(nextAssets).map(async ([id, asset]) => {
      if (!asset.path || asset.dataUrl) return;
      const dataUrl = await urlToDataUrl(assetSrc(asset));
      if (!dataUrl) return;
      const { path: _drop, ...rest } = asset;
      void _drop;
      nextAssets[id] = { ...rest, dataUrl };
    })
  );
  return { ...project, localAssets: nextAssets };
}

/** How many places (node fields / beats / sprite layers) reference this asset. */
export function countAssetUsage(project: StoryProject, assetId: string): number {
  let count = 0;
  for (const node of Object.values(project.nodes)) {
    const scene = node.sceneData;
    if (scene.bgAssetId === assetId) count += 1;
    if (scene.avatarAssetId === assetId) count += 1;
    count += scene.sprites.filter((sp) => sp.assetId === assetId).length;
    for (const beat of scene.beats ?? []) {
      if (beat.bgAssetId === assetId) count += 1;
      if (beat.spriteAssetId === assetId) count += 1;
      if (beat.avatarAssetId === assetId) count += 1;
      count += (beat.sprites ?? []).filter((sp) => sp.assetId === assetId).length;
    }
  }
  return count;
}
