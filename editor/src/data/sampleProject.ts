import {
  SceneContent,
  SceneVisualStyle,
  StoryNode,
  StoryProject,
  TitleCardData,
} from '../types/story';
import importedStoryJson from './importedStory.json';

/**
 * Neutral ("原图") look: no LUT, no posterize, no halftone, no vignette.
 * Any missing/legacy style field falls back to these values.
 */
export const NEUTRAL_STYLE: SceneVisualStyle = {
  colorPresetId: 'original',
  exposure: 27,
  contrast: 50,
  levels: 0,
  halftone: 0,
  vignette: 0,
  blur: 0,
  cameraZoom: 100,
  cameraX: 50,
  cameraY: 50,
  showFooterMenu: true,
};

/** Fills in any missing style field and drops the removed snow-particle settings. */
export function normalizeSceneData(scene: SceneContent): SceneContent {
  const rawStyle = (scene.style ?? {}) as Partial<SceneVisualStyle> & { snow?: unknown };
  const style: SceneVisualStyle = {
    colorPresetId: rawStyle.colorPresetId || NEUTRAL_STYLE.colorPresetId,
    exposure: typeof rawStyle.exposure === 'number' ? rawStyle.exposure : NEUTRAL_STYLE.exposure,
    contrast: typeof rawStyle.contrast === 'number' ? rawStyle.contrast : NEUTRAL_STYLE.contrast,
    levels: typeof rawStyle.levels === 'number' ? rawStyle.levels : NEUTRAL_STYLE.levels,
    halftone: typeof rawStyle.halftone === 'number' ? rawStyle.halftone : NEUTRAL_STYLE.halftone,
    vignette: typeof rawStyle.vignette === 'number' ? rawStyle.vignette : NEUTRAL_STYLE.vignette,
    blur: typeof rawStyle.blur === 'number' ? rawStyle.blur : NEUTRAL_STYLE.blur,
    cameraZoom:
      typeof rawStyle.cameraZoom === 'number' ? rawStyle.cameraZoom : NEUTRAL_STYLE.cameraZoom,
    cameraX: typeof rawStyle.cameraX === 'number' ? rawStyle.cameraX : NEUTRAL_STYLE.cameraX,
    cameraY: typeof rawStyle.cameraY === 'number' ? rawStyle.cameraY : NEUTRAL_STYLE.cameraY,
    showFooterMenu:
      typeof rawStyle.showFooterMenu === 'boolean'
        ? rawStyle.showFooterMenu
        : NEUTRAL_STYLE.showFooterMenu,
  };
  const { snow: _legacySnow, ...restStyle } = rawStyle as Record<string, unknown>;
  void _legacySnow;
  return {
    ...scene,
    style: { ...(restStyle as Partial<SceneVisualStyle>), ...style },
  };
}

/** Normalizes a whole project loaded from localStorage / disk (legacy data tolerant). */
export function normalizeProject(project: StoryProject): StoryProject {
  const nodes: Record<string, StoryNode> = {};
  for (const [id, node] of Object.entries(project.nodes ?? {})) {
    const sceneData = normalizeSceneData(node.sceneData);
    if (sceneData.beats) {
      sceneData.beats = sceneData.beats.map((b) => {
        const { snowEnabled: _snow, ...rest } = b as typeof b & { snowEnabled?: boolean };
        void _snow;
        return rest;
      });
    }
    nodes[id] = { ...node, sceneData };
  }
  return { ...project, nodes, localAssets: project.localAssets ?? {} };
}

export function createImportedStoryProject(): StoryProject {
  const clone = JSON.parse(JSON.stringify(importedStoryJson)) as StoryProject;
  clone.updatedAt = Date.now();
  return normalizeProject(clone);
}

export function uid(prefix = 'id'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}_${Date.now().toString(36).slice(-4)}`;
}

export function createDefaultTitleData(
  overrides?: Partial<TitleCardData>
): TitleCardData {
  return {
    episode: '2',
    title: 'MARINA',
    fontSize: 230,
    letterSpacing: 0,
    inkWear: 20,
    glitchSlice: 46,
    ...overrides,
  };
}

export function createDefaultSceneData(
  overrides?: Partial<SceneContent>
): SceneContent {
  return {
    bgEnabled: true,
    bgAssetId: '',
    bgMode: 'fullscreen',
    dialogueEnabled: true,
    dialogueText:
      '离得越远，那些微小的波动就越显得微不足道。一旦升得足够高，你的肉眼便再也无法分辨它们',
    fontSize: 24,
    boxY: 520,
    typeSpeed: 28,
    nameplateEnabled: false,
    speakerName: '阿莎雅',
    dateEnabled: true,
    dateText: '十二月 三十一日',
    dateX: 150,
    dateY: 66,
    avatarEnabled: false,
    avatarAssetId: '',
    avatarPosition: 'right',
    avatarSize: 170,
    sprites: [],
    style: {
      colorPresetId: 'original',
      exposure: 27,
      contrast: 50,
      levels: 0,
      halftone: 0,
      vignette: 0,
      blur: 0,
      cameraZoom: 100,
      cameraX: 50,
      cameraY: 50,
      showFooterMenu: true,
    },
    ...overrides,
  };
}

export function cloneSceneData(scene: SceneContent): SceneContent {
  return JSON.parse(JSON.stringify(scene)) as SceneContent;
}

export function createStoryNode(
  type: StoryNode['type'],
  x: number,
  y: number,
  label: string,
  inheritScene?: SceneContent
): StoryNode {
  return {
    id: uid('node'),
    type,
    label,
    x,
    y,
    titleData: createDefaultTitleData(),
    sceneData: inheritScene ? cloneSceneData(inheritScene) : createDefaultSceneData(),
    nextNodeId: null,
    onEnterEffects: [],
    choices: [],
    conditionBranches:
      type === 'condition'
        ? [
            { id: uid('cond'), label: '满足条件', condition: null, targetNodeId: null },
            { id: uid('cond'), label: '否则 Else', condition: null, targetNodeId: null },
          ]
        : [],
    endingCode: type === 'ending' ? 'END 01' : '',
    endingSummary: type === 'ending' ? '故事在此告一段落。' : '',
  };
}

export function createSampleProject(): StoryProject {
  const varTrust = 'var_trust';
  const varHasKey = 'var_key';
  const varSanity = 'var_sanity';

  const nTitle = 'node_title';
  const nIntro = 'node_intro';
  const nCorridor = 'node_corridor';
  const nAskMarina = 'node_ask_marina';
  const nPocketKey = 'node_pocket_key';
  const nTower = 'node_tower';
  const nCond = 'node_cond_check';
  const nEndDecode = 'node_end_decode';
  const nEndEcho = 'node_end_echo';

  const nodes: Record<string, StoryNode> = {
    [nTitle]: {
      id: nTitle,
      type: 'title',
      label: '[EP 2] MARINA',
      x: 60,
      y: 220,
      titleData: createDefaultTitleData({
        episode: '2',
        title: 'MARINA',
        inkWear: 22,
        glitchSlice: 48,
      }),
      sceneData: createDefaultSceneData(),
      nextNodeId: nIntro,
      onEnterEffects: [],
      choices: [],
      conditionBranches: [],
      endingCode: '',
      endingSummary: '',
    },
    [nIntro]: {
      id: nIntro,
      type: 'scene',
      label: '宿舍清晨 · 信号',
      x: 360,
      y: 220,
      titleData: createDefaultTitleData(),
      sceneData: createDefaultSceneData({
        bgAssetId: '',
        bgMode: 'fullscreen',
        nameplateEnabled: true,
        speakerName: '阿莎雅',
        avatarEnabled: true,
        avatarAssetId: '',
        dialogueText:
          '离得越远，那些微小的波动就越显得微不足道。可昨天凌晨两点，收音机里明明传出了三声间隔相等的脉冲',
        style: {
          ...createDefaultSceneData().style,
        },
      }),
      nextNodeId: nCorridor,
      onEnterEffects: [],
      choices: [],
      conditionBranches: [],
      endingCode: '',
      endingSummary: '',
    },
    [nCorridor]: {
      id: nCorridor,
      type: 'scene',
      label: '走廊分岔 · 玛丽娜',
      x: 680,
      y: 220,
      titleData: createDefaultTitleData(),
      sceneData: createDefaultSceneData({
        bgAssetId: '',
        bgMode: 'fullscreen',
        nameplateEnabled: true,
        speakerName: '玛丽娜',
        avatarEnabled: true,
        avatarAssetId: '',
        dialogueText:
          '玛丽娜停在走廊尽头的窗格阴影下，手里的金属钥匙在冷光中闪了一下。她看着你：这么早去顶楼吗？',
        sprites: [
          {
            id: 'spr_marina_1',
            name: '玛丽娜 · 平静',
            assetId: '',
            visible: true,
            quickPos: 'center',
            scale: 100,
            offsetX: 0,
            offsetY: 0,
            flipX: false,
          },
        ],
        style: {
          ...createDefaultSceneData().style,
        },
      }),
      nextNodeId: null,
      onEnterEffects: [],
      choices: [
        {
          id: 'ch_ask',
          text: '询问她昨夜是否也听见了短波载波',
          targetNodeId: nAskMarina,
          condition: null,
          hideWhenLocked: false,
          lockedHint: '',
          effects: [
            { id: 'ef_1', variableId: varTrust, op: '+=', value: '1' },
          ],
        },
        {
          id: 'ch_key',
          text: '不动声色，趁她转身时取走配电箱备用钥匙',
          targetNodeId: nPocketKey,
          condition: null,
          hideWhenLocked: false,
          lockedHint: '',
          effects: [
            { id: 'ef_2', variableId: varHasKey, op: '=', value: 'true' },
            { id: 'ef_3', variableId: varSanity, op: '-=', value: '15' },
          ],
        },
      ],
      conditionBranches: [],
      endingCode: '',
      endingSummary: '',
    },
    [nAskMarina]: {
      id: nAskMarina,
      type: 'scene',
      label: '坦诚交谈',
      x: 1020,
      y: 90,
      titleData: createDefaultTitleData(),
      sceneData: createDefaultSceneData({
        bgAssetId: '',
        bgMode: 'fullscreen',
        nameplateEnabled: true,
        speakerName: '玛丽娜',
        avatarEnabled: true,
        avatarAssetId: '',
        dialogueText:
          '她沉默了几秒，嘴角扯出一点几乎看不见的笑意：我以为只有天线塔上的铁皮会记住那种声音。拿着这个，一起上去',
        sprites: [
          {
            id: 'spr_marina_2',
            name: '玛丽娜 · 微笑',
            assetId: '',
            visible: true,
            quickPos: 'center',
            scale: 100,
            offsetX: 0,
            offsetY: 0,
            flipX: false,
          },
        ],
        style: {
          ...createDefaultSceneData().style,
        },
      }),
      nextNodeId: nTower,
      onEnterEffects: [{ id: 'ef_4', variableId: varHasKey, op: '=', value: 'true' }],
      choices: [],
      conditionBranches: [],
      endingCode: '',
      endingSummary: '',
    },
    [nPocketKey]: {
      id: nPocketKey,
      type: 'scene',
      label: '独自隐瞒',
      x: 1020,
      y: 350,
      titleData: createDefaultTitleData(),
      sceneData: createDefaultSceneData({
        bgAssetId: '',
        bgMode: 'fullscreen',
        nameplateEnabled: true,
        speakerName: '阿莎雅',
        avatarEnabled: true,
        avatarAssetId: '',
        dialogueText:
          '冰冷的黄铜钥匙贴着掌心。身后的脚步声消失在楼梯转角，只剩空气里越发清晰的静电嗡鸣（当前理智：{{sanity}}）',
        sprites: [],
        style: {
          ...createDefaultSceneData().style,
        },
      }),
      nextNodeId: nTower,
      onEnterEffects: [],
      choices: [],
      conditionBranches: [],
      endingCode: '',
      endingSummary: '',
    },
    [nTower]: {
      id: nTower,
      type: 'scene',
      label: '无线电塔 · 抉择前夜',
      x: 1360,
      y: 220,
      titleData: createDefaultTitleData(),
      sceneData: createDefaultSceneData({
        bgAssetId: '',
        bgMode: 'fullscreen',
        dateText: '一月 一日',
        nameplateEnabled: true,
        speakerName: '阿莎雅',
        avatarEnabled: true,
        avatarAssetId: '',
        dialogueText:
          '暴雪砸在发射塔的铁桁架上。控制箱铁门紧锁——此刻你口袋里的重量将决定频道是否还能接通',
        sprites: [
          {
            id: 'spr_asya_tower',
            name: '阿莎雅 · 惊愕',
            assetId: '',
            visible: true,
            quickPos: 'center',
            scale: 104,
            offsetX: 0,
            offsetY: 10,
            flipX: false,
          },
        ],
        style: {
          ...createDefaultSceneData().style,
          halftone: 88,
          vignette: 72,
        },
      }),
      nextNodeId: nCond,
      onEnterEffects: [],
      choices: [],
      conditionBranches: [],
      endingCode: '',
      endingSummary: '',
    },
    [nCond]: {
      id: nCond,
      type: 'condition',
      label: '条件分流 · 密钥与信任',
      x: 1690,
      y: 220,
      titleData: createDefaultTitleData(),
      sceneData: createDefaultSceneData(),
      nextNodeId: null,
      onEnterEffects: [],
      choices: [],
      conditionBranches: [
        {
          id: 'cb_1',
          label: '持有钥匙 且 信任≥1',
          condition: { variableId: varTrust, op: '>=', value: '1' },
          targetNodeId: nEndDecode,
        },
        {
          id: 'cb_2',
          label: '否则 (独行路线)',
          condition: null,
          targetNodeId: nEndEcho,
        },
      ],
      endingCode: '',
      endingSummary: '',
    },
    [nEndDecode]: {
      id: nEndDecode,
      type: 'ending',
      label: '结局 A · 破译载波',
      x: 2020,
      y: 90,
      titleData: createDefaultTitleData(),
      sceneData: createDefaultSceneData({
        bgAssetId: '',
        bgMode: 'fullscreen',
        dateText: '一月 一日 · 03:14',
        nameplateEnabled: true,
        speakerName: '阿莎雅 & 玛丽娜',
        avatarEnabled: true,
        avatarAssetId: '',
        dialogueText:
          '绿色示波器猛地跃起一道完整的正弦波形。雪幕之外，整座封闭城市第一次在黑夜里听见了彼此的坐标',
        sprites: [
          {
            id: 'spr_marina_end',
            name: '玛丽娜 · 微笑',
            assetId: '',
            visible: true,
            quickPos: 'left',
            scale: 98,
            offsetX: -20,
            offsetY: 12,
            flipX: false,
          },
          {
            id: 'spr_asya_end',
            name: '阿莎雅 · 微笑',
            assetId: '',
            visible: true,
            quickPos: 'right',
            scale: 98,
            offsetX: 20,
            offsetY: 12,
            flipX: true,
          },
        ],
        style: {
          ...createDefaultSceneData().style,
          halftone: 76,
        },
      }),
      nextNodeId: null,
      onEnterEffects: [],
      choices: [],
      conditionBranches: [],
      endingCode: 'END 01 // SIGNAL LOCKED',
      endingSummary: '与玛丽娜合作破译了来自冻原上空的未知短波信号。',
    },
    [nEndEcho]: {
      id: nEndEcho,
      type: 'ending',
      label: '结局 B · 冻原回声',
      x: 2020,
      y: 350,
      titleData: createDefaultTitleData(),
      sceneData: createDefaultSceneData({
        bgAssetId: '',
        bgMode: 'fullscreen',
        dateText: '一月 二日',
        nameplateEnabled: true,
        speakerName: '阿莎雅',
        avatarEnabled: true,
        avatarAssetId: '',
        dialogueText:
          '虽然打开了铁箱，磁带却在零下四十度的风里彻底冻结。远方烟囱的白烟缓缓融入灰色天际，只剩下你自己的呼吸声',
        sprites: [],
        style: {
          ...createDefaultSceneData().style,
          halftone: 90,
          vignette: 80,
        },
      }),
      nextNodeId: null,
      onEnterEffects: [],
      choices: [],
      conditionBranches: [],
      endingCode: 'END 02 // FROZEN STATIC',
      endingSummary: '独自面对失效的发报机，信号消散在沃尔库塔的冬雪之中。',
    },
  };

  return {
    version: 2,
    id: 'proj_zato_demo',
    title: '频率 1986 // Z.A.T.O. 分支示例',
    startNodeId: nTitle,
    variables: [
      {
        id: varTrust,
        name: 'trust',
        label: '玛丽娜信任度',
        type: 'number',
        initialValue: 0,
        description: '决定最终能否协同调频',
      },
      {
        id: varHasKey,
        name: 'has_key',
        label: '拥有配电箱钥匙',
        type: 'boolean',
        initialValue: false,
        description: '是否取得发射塔备用钥匙',
      },
      {
        id: varSanity,
        name: 'sanity',
        label: '精神稳定度',
        type: 'number',
        initialValue: 100,
        description: '隐瞒或目睹异常现象时下降',
      },
    ],
    nodes,
    localAssets: {},
    updatedAt: Date.now(),
  };
}
