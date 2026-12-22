export type WorkspaceMode = 'graph' | 'scene' | 'title';

export type NodeType = 'title' | 'scene' | 'condition' | 'ending';

export type VariableType = 'number' | 'boolean' | 'string';

export interface StoryVariable {
  id: string;
  name: string; // identifier used in expressions & {{name}}
  label: string;
  type: VariableType;
  initialValue: number | boolean | string;
  description?: string;
}

export type CompareOp = '==' | '!=' | '>=' | '<=' | '>' | '<';

export interface ConditionClause {
  variableId: string;
  op: CompareOp;
  value: string;
}

export type EffectOp = '=' | '+=' | '-=';

export interface VariableEffect {
  id: string;
  variableId: string;
  op: EffectOp;
  value: string;
}

export interface SpriteLayer {
  id: string;
  name: string;
  assetId: string; // builtin:* or local:*
  visible: boolean;
  quickPos: 'left' | 'center' | 'right';
  scale: number; // 40 - 160
  offsetX: number; // -500 - 500
  offsetY: number; // -300 - 300
  flipX: boolean;
  silhouette?: boolean; // 剪影遮罩（身份未揭晓时渲染黑影轮廓）
}

export interface SceneVisualStyle {
  colorPresetId: string;
  exposure: number; // 0 - 55 (neutral 27)
  contrast: number; // 0 - 100 (neutral 50)
  levels: number; // 0 - 100 (neutral 0 = no posterize)
  halftone: number; // 0 - 100 (neutral 0 = no dither)
  vignette: number; // 0 - 100 (neutral 0)
  blur: number; // 0 - 8 (default 0)
  cameraZoom: number; // 100 - 180 (default 100)
  cameraX: number; // 0 - 100 (default 50)
  cameraY: number; // 0 - 100 (default 50)
  showFooterMenu: boolean;
}

export interface SceneBeat {
  id: string;
  text: string;
  speakerName?: string;
  nameplateEnabled?: boolean;
  bgAssetId?: string;
  bgLabel?: string;
  sprites?: SpriteLayer[];
  spriteAssetId?: string | null;
  spriteLabel?: string;
  avatarEnabled?: boolean;
  avatarAssetId?: string | null;
  avatarSilhouette?: boolean;
  colorPresetId?: string;
  dateText?: string;
  cueNote?: string;
}

export interface SceneContent {
  bgEnabled: boolean;
  bgAssetId: string;
  bgMode: 'framed' | 'fullscreen';
  dialogueEnabled: boolean;
  dialogueText: string;
  fontSize: number; // 20 - 42 (default 24)
  boxY: number; // 470 - 580 (default 520)
  typeSpeed: number; // 5 - 80 (default 28)
  nameplateEnabled: boolean;
  speakerName: string;
  dateEnabled: boolean;
  dateText: string;
  dateX: number; // 40 - 300 (default 150)
  dateY: number; // 30 - 85 (default 66)
  avatarEnabled: boolean;
  avatarAssetId: string;
  avatarSilhouette?: boolean;
  avatarPosition: 'left' | 'right';
  avatarSize: number; // 90 - 230 (default 170)
  sprites: SpriteLayer[];
  style: SceneVisualStyle;
  beats?: SceneBeat[];
}

export interface TitleCardData {
  episode: string;
  title: string;
  fontSize: number; // 120 - 270 (default 230)
  letterSpacing: number; // -4 - 18 (default 0)
  inkWear: number; // 0 - 100 (default 20)
  glitchSlice: number; // 0 - 100 (default 46)
}

export interface ChoiceOption {
  id: string;
  text: string;
  targetNodeId: string | null;
  condition: ConditionClause | null;
  allConditions?: ConditionClause[];
  hideWhenLocked: boolean;
  lockedHint: string;
  effects: VariableEffect[];
}

export interface ConditionBranch {
  id: string;
  label: string;
  condition: ConditionClause | null; // null = Else branch
  allConditions?: ConditionClause[]; // optional AND-list of conditions
  conditionCombinator?: 'and' | 'or';
  targetNodeId: string | null;
}

export interface StoryNode {
  id: string;
  type: NodeType;
  label: string; // editor short title e.g. "场景 1"
  x: number;
  y: number;
  // For 'title' nodes
  titleData: TitleCardData;
  // For 'scene' & 'ending' nodes
  sceneData: SceneContent;
  // Branching controls
  nextNodeId: string | null; // linear next (used when choices.length === 0)
  onEnterEffects: VariableEffect[];
  choices: ChoiceOption[]; // used by 'scene' when branching
  // For 'condition' nodes
  conditionBranches: ConditionBranch[];
  // For 'ending' nodes
  endingCode: string;
  endingSummary: string;
}

export interface LocalAsset {
  id: string; // e.g. "local:1234"
  name: string;
  kind: 'background' | 'sprite' | 'avatar';
  mimeType: string;
  /** Relative path inside the project, e.g. "media/abc123-bg.png". Preferred. */
  path?: string;
  /** Legacy inline payload (old projects / static-hosting fallback). */
  dataUrl?: string;
  /** Byte size of the stored file, when known. */
  size?: number;
  createdAt: number;
}

export interface StoryProject {
  version: number;
  id: string;
  title: string;
  startNodeId: string;
  variables: StoryVariable[];
  nodes: Record<string, StoryNode>;
  localAssets: Record<string, LocalAsset>;
  updatedAt: number;
}

export interface BuiltinAsset {
  id: string;
  name: string;
  kind: 'background' | 'sprite' | 'avatar';
  category: string;
  character?: string;
  tags: string[];
  dataUrl: string;
  width: number;
  height: number;
}
