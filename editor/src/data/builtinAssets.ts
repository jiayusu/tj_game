import { BuiltinAsset } from '../types/story';

/**
 * Built-in asset library.
 *
 * The editor no longer ships any pre-made backgrounds, character sprites or
 * default avatars — every visual asset is expected to be uploaded by the author
 * through the scene inspector (stored in `project.localAssets`).
 *
 * The array is kept (empty) so the rest of the app — asset pickers, the canvas
 * renderer, the HTML exporter — keeps working without special-casing.
 */
export const BUILTIN_ASSETS: BuiltinAsset[] = [];

export function findBuiltinAsset(id: string): BuiltinAsset | undefined {
  if (!id) return undefined;
  return BUILTIN_ASSETS.find((a) => a.id === id);
}
