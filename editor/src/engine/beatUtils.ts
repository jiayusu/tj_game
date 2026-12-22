import { SceneBeat, SceneContent, SpriteLayer } from '../types/story';

/**
 * Resolves a SceneContent overlaid with a specific beat index (if `scene.beats` is populated).
 */
export function resolveBeatScene(
  baseScene: SceneContent,
  beatIndex: number
): { scene: SceneContent; beat: SceneBeat | null; totalBeats: number } {
  const beats = baseScene.beats;
  if (!beats || beats.length === 0) {
    return { scene: baseScene, beat: null, totalBeats: 1 };
  }

  const clampedIdx = Math.max(0, Math.min(beats.length - 1, beatIndex));
  const beat = beats[clampedIdx];

  let sprites: SpriteLayer[] = baseScene.sprites;
  if (beat.sprites !== undefined) {
    sprites = beat.sprites;
  } else if (beat.spriteAssetId === null) {
    sprites = [];
  } else if (typeof beat.spriteAssetId === 'string' && beat.spriteAssetId.length > 0) {
    if (baseScene.sprites.length > 0) {
      sprites = [
        {
          ...baseScene.sprites[0],
          assetId: beat.spriteAssetId,
          name: beat.spriteLabel || baseScene.sprites[0].name,
          visible: true,
        },
        ...baseScene.sprites.slice(1),
      ];
    } else {
      sprites = [
        {
          id: `beat_spr_${beat.id}`,
          name: beat.spriteLabel || '立绘',
          assetId: beat.spriteAssetId,
          visible: true,
          quickPos: 'center',
          scale: 100,
          offsetX: 0,
          offsetY: 0,
          flipX: false,
        },
      ];
    }
  }

  const resolvedAvatarId =
    typeof beat.avatarAssetId === 'string'
      ? beat.avatarAssetId
      : baseScene.avatarAssetId;
  const resolvedAvatarEnabled =
    beat.avatarEnabled !== undefined
      ? beat.avatarEnabled
      : beat.avatarAssetId === null || beat.avatarAssetId === ''
      ? false
      : beat.avatarAssetId
      ? true
      : baseScene.avatarEnabled;

  const resolved: SceneContent = {
    ...baseScene,
    dialogueText: beat.text,
    speakerName:
      beat.speakerName !== undefined ? beat.speakerName : baseScene.speakerName,
    nameplateEnabled:
      beat.nameplateEnabled !== undefined
        ? beat.nameplateEnabled
        : baseScene.nameplateEnabled,
    bgAssetId: beat.bgAssetId || baseScene.bgAssetId,
    avatarEnabled: resolvedAvatarEnabled,
    avatarAssetId: resolvedAvatarId,
    avatarSilhouette:
      beat.avatarSilhouette !== undefined
        ? beat.avatarSilhouette
        : baseScene.avatarSilhouette,
    dateText: beat.dateText !== undefined ? beat.dateText : baseScene.dateText,
    sprites,
    style: {
      ...baseScene.style,
      colorPresetId: beat.colorPresetId || baseScene.style.colorPresetId,
    },
  };

  return { scene: resolved, beat, totalBeats: beats.length };
}
