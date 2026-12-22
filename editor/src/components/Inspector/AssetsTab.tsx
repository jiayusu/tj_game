import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  Plus,
  Search,
  Upload,
  X,
} from 'lucide-react';
import { BUILTIN_ASSETS } from '../../data/builtinAssets';
import { assetSrc, countAssetUsage, readFileAsDataUrl, uploadAssetFile } from '../../engine/assetStore';
import { uid } from '../../data/sampleProject';
import {
  LocalAsset,
  SceneContent,
  SpriteLayer,
  StoryNode,
  StoryProject,
} from '../../types/story';
import { RangeControl, SwitchControl } from '../ui/Controls';

interface AssetsTabProps {
  project: StoryProject;
  node: StoryNode;
  onUpdateNode: (
    nodeId: string,
    updater: (n: StoryNode) => StoryNode,
    recordHistory?: boolean
  ) => void;
  onAddLocalAsset: (asset: Omit<LocalAsset, 'id' | 'createdAt'>) => string;
  onDeleteLocalAsset: (assetId: string) => void;
  onSyncFromParent: () => boolean;
  onPropagateBackgroundForward?: () => void;
  onPropagateSpritesForward?: () => void;
  onPropagateSpritesChapterForward?: () => number | void;
  onPropagateAvatarForward?: () => void;
  onDisableAllAvatars?: () => void;
}

export const AssetsTab: React.FC<AssetsTabProps> = ({
  project,
  node,
  onUpdateNode,
  onAddLocalAsset,
  onDeleteLocalAsset,
  onSyncFromParent,
  onPropagateBackgroundForward,
  onPropagateSpritesForward,
  onPropagateSpritesChapterForward,
  onPropagateAvatarForward,
  onDisableAllAvatars,
}) => {
  const scene = node.sceneData;

  const [uploadError, setUploadError] = useState('');
  const [spriteHint, setSpriteHint] = useState('');
  const [bgSource, setBgSource] = useState<'builtin' | 'local'>('local');
  const [bgCategory, setBgCategory] = useState('全部');
  const [bgQuery, setBgQuery] = useState('');

  const [spriteSource, setSpriteSource] = useState<'builtin' | 'local'>('local');
  const [spriteCategory, setSpriteCategory] = useState('全部');
  const [spriteQuery, setSpriteQuery] = useState('');
  const [activeSpriteId, setActiveSpriteId] = useState<string>(
    scene.sprites[0]?.id ?? ''
  );
  const [propHint, setPropHint] = useState('');
  const [chapterPropHint, setChapterPropHint] = useState('');
  const [avatarSyncHint, setAvatarSyncHint] = useState('');

  useEffect(() => {
    if (scene.sprites.length === 0) {
      setActiveSpriteId('');
    } else if (!scene.sprites.some((s) => s.id === activeSpriteId)) {
      setActiveSpriteId(scene.sprites[0].id);
    }
  }, [scene.sprites, activeSpriteId]);

  const [avatarSource, setAvatarSource] = useState<'builtin' | 'local'>('local');
  const [avatarCategory, setAvatarCategory] = useState('全部');

  const [syncHint, setSyncHint] = useState('');
  const [bgPropHint, setBgPropHint] = useState('');

  const bgFileRef = useRef<HTMLInputElement>(null);
  // 两个上传入口各用各的 ref：共用同一个 ref 时，切换面板后可能指向已卸载的 input，
  // 于是点击按钮什么都不会发生。
  const spriteActiveFileRef = useRef<HTMLInputElement>(null);
  const spriteLibraryFileRef = useRef<HTMLInputElement>(null);
  const avatarFileRef = useRef<HTMLInputElement>(null);

  const updateScene = (patch: Partial<SceneContent>) => {
    onUpdateNode(node.id, (cur) => ({
      ...cur,
      sceneData: { ...cur.sceneData, ...patch },
    }));
  };

  const handleUpload = async (
    file: File | undefined,
    kind: LocalAsset['kind'],
    onCreated: (assetId: string, name: string) => void
  ): Promise<boolean> => {
    if (!file) return false;
    const cleanName = file.name.replace(/\.[^.]+$/, '');
    const mimeType = file.type || 'image/png';

    // Preferred: write the file to media/ and keep only the relative path.
    const uploaded = await uploadAssetFile(file);
    setUploadError('');
    if (uploaded) {
      const id = onAddLocalAsset({
        name: cleanName,
        kind,
        mimeType: uploaded.mimeType,
        path: uploaded.path,
        size: uploaded.size,
      });
      onCreated(id, cleanName);
      return true;
    }

    // Fallback (no file API, e.g. static hosting): inline the payload.
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const id = onAddLocalAsset({ name: cleanName, kind, mimeType, dataUrl });
      onCreated(id, cleanName);
      return true;
    } catch {
      setUploadError(`「${file.name}」读取失败，请重试`);
      return false;
    }
  };

  const flashSpriteHint = (message: string) => {
    setSpriteHint(message);
    window.setTimeout(() => setSpriteHint(''), 3000);
  };

  const handleDeleteAsset = (asset: { id: string; name: string }) => {
    const used = countAssetUsage(project, asset.id);
    const message =
      used > 0
        ? `「${asset.name}」正被 ${used} 处引用。\n删除后这些引用会被清空（背景变空、立绘移除），图片文件也会一并删除。\n\n确定删除？`
        : `删除素材「${asset.name}」？图片文件会一并从 media/ 目录移除。`;
    if (!window.confirm(message)) return;
    onDeleteLocalAsset(asset.id);
  };

  // Backgrounds
  const builtinBgs = useMemo(
    () => BUILTIN_ASSETS.filter((a) => a.kind === 'background'),
    []
  );
  const localBgs = useMemo(
    () => Object.values(project.localAssets).filter((a) => a.kind === 'background'),
    [project.localAssets]
  );
  const filteredBgs = useMemo(() => {
    const q = bgQuery.trim().toLowerCase();
    return builtinBgs.filter((a) => {
      if (bgCategory !== '全部' && a.category !== bgCategory) return false;
      if (q && !a.name.toLowerCase().includes(q) && !a.tags.some((t) => t.toLowerCase().includes(q))) {
        return false;
      }
      return true;
    });
  }, [builtinBgs, bgCategory, bgQuery]);

  // Sprites
  const builtinSprites = useMemo(
    () => BUILTIN_ASSETS.filter((a) => a.kind === 'sprite'),
    []
  );
  const spriteCategories = useMemo(
    () => ['全部', ...Array.from(new Set(builtinSprites.map((a) => a.category)))],
    [builtinSprites]
  );
  const localSprites = useMemo(
    () => Object.values(project.localAssets).filter((a) => a.kind === 'sprite'),
    [project.localAssets]
  );
  const filteredSprites = useMemo(() => {
    const q = spriteQuery.trim().toLowerCase();
    return builtinSprites.filter((a) => {
      if (spriteCategory !== '全部' && a.category !== spriteCategory) return false;
      if (q && !a.name.toLowerCase().includes(q) && !a.tags.some((t) => t.toLowerCase().includes(q))) {
        return false;
      }
      return true;
    });
  }, [builtinSprites, spriteCategory, spriteQuery]);

  // Avatars
  const builtinAvatars = useMemo(
    () => BUILTIN_ASSETS.filter((a) => a.kind === 'avatar'),
    []
  );
  const avatarCategories = useMemo(
    () => ['全部', ...Array.from(new Set(builtinAvatars.map((a) => a.category)))],
    [builtinAvatars]
  );
  const localAvatars = useMemo(
    () => Object.values(project.localAssets).filter((a) => a.kind === 'avatar'),
    [project.localAssets]
  );
  const filteredAvatars = useMemo(
    () =>
      builtinAvatars.filter(
        (a) => avatarCategory === '全部' || a.category === avatarCategory
      ),
    [builtinAvatars, avatarCategory]
  );

  const activeSprite =
    scene.sprites.find((s) => s.id === activeSpriteId) ?? scene.sprites[0] ?? null;

  const updateActiveSprite = (patch: Partial<SpriteLayer>) => {
    if (!activeSprite) return;
    updateScene({
      sprites: scene.sprites.map((s) =>
        s.id === activeSprite.id ? { ...s, ...patch } : s
      ),
    });
  };

  const addSpriteLayer = (assetId = '', name = '新立绘') => {
    const layer: SpriteLayer = {
      id: uid('spr'),
      name,
      assetId,
      visible: true,
      quickPos: 'center',
      scale: 100,
      offsetX: 0,
      offsetY: 0,
      flipX: false,
      silhouette: false,
    };
    updateScene({ sprites: [...scene.sprites, layer] });
    setActiveSpriteId(layer.id);
  };

  const moveSpriteLayer = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= scene.sprites.length) return;
    const copy = [...scene.sprites];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item);
    updateScene({ sprites: copy });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {uploadError && (
        <div
          style={{
            fontSize: 11,
            color: '#cf6a6a',
            border: '1px solid #4a2323',
            background: '#150909',
            padding: '6px 8px',
          }}
        >
          {uploadError}
        </div>
      )}

      {/* Quick Inherit from Parent */}
      <button
        type="button"
        className="zato-btn"
        style={{ width: '100%', fontSize: 12, justifyContent: 'space-between' }}
        onClick={() => {
          const ok = onSyncFromParent();
          setSyncHint(ok ? '已从上游节点同步背景、立绘与滤镜样式' : '当前节点暂无上游场景');
          window.setTimeout(() => setSyncHint(''), 2400);
        }}
      >
        <span>从上游节点同步画面构图</span>
        <span className="mono" style={{ fontSize: 11, color: '#888' }}>
          {syncHint || '沿用画面 ↙'}
        </span>
      </button>

      {/* 背景 */}
      <div className="inspector-section">
        <div className="inspector-section-header">
          <span>背景</span>
          <SwitchControl
            checked={scene.bgEnabled}
            onChange={(v) => updateScene({ bgEnabled: v })}
          />
        </div>
        {scene.bgEnabled && (
          <div className="inspector-section-body">
            <input
              ref={bgFileRef}
              type="file"
              accept="image/*"
              style={{ display: 'none' }}
              onChange={(e) => {
                handleUpload(e.target.files?.[0], 'background', (id) => {
                  updateScene({ bgAssetId: id });
                  setBgSource('local');
                });
                e.target.value = '';
              }}
            />
            <button
              type="button"
              className="zato-btn"
              style={{ width: '100%', justifyContent: 'space-between' }}
              onClick={() => bgFileRef.current?.click()}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Upload size={13} /> 从设备上传背景图片
              </span>
              <span className="mono" style={{ fontSize: 11, color: '#777' }}>
                ↗
              </span>
            </button>

            <div>
              <div style={{ fontSize: 12, color: '#8c8c8c', marginBottom: 4 }}>
                显示方式
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 0 }}>
                <button
                  type="button"
                  className={`zato-btn ${scene.bgMode === 'fullscreen' ? 'zato-btn-primary' : ''}`}
                  onClick={() => updateScene({ bgMode: 'fullscreen' })}
                >
                  全屏
                </button>
                <button
                  type="button"
                  className={`zato-btn ${scene.bgMode === 'framed' ? 'zato-btn-primary' : ''}`}
                  onClick={() => updateScene({ bgMode: 'framed' })}
                >
                  框内
                </button>
              </div>
            </div>

            {onPropagateBackgroundForward && (
              <button
                type="button"
                className="zato-btn"
                style={{ width: '100%', fontSize: 11, justifyContent: 'space-between' }}
                onClick={() => {
                  onPropagateBackgroundForward();
                  setBgPropHint('已应用到本节点后续分镜');
                  window.setTimeout(() => setBgPropHint(''), 2200);
                }}
              >
                <span>将当前背景应用到本节点后续分镜</span>
                <span className="mono" style={{ color: '#76b88e' }}>
                  {bgPropHint || '↓'}
                </span>
              </button>
            )}

            {/* Source toggle */}
            <div style={{ display: 'grid', gridTemplateColumns: builtinBgs.length > 0 ? '1fr 1fr' : '1fr', borderBottom: '1px solid #252525' }}>
              <button
                type="button"
                onClick={() => setBgSource('builtin')}
                style={{
                  display: builtinBgs.length > 0 ? undefined : 'none',
                  padding: '6px 0',
                  fontSize: 12,
                  borderBottom: bgSource === 'builtin' ? '2px solid #f0f0f0' : '2px solid transparent',
                  color: bgSource === 'builtin' ? '#f0f0f0' : '#777',
                }}
              >
                内置素材 ({builtinBgs.length})
              </button>
              <button
                type="button"
                onClick={() => setBgSource('local')}
                style={{
                  padding: '6px 0',
                  fontSize: 12,
                  borderBottom: bgSource === 'local' ? '2px solid #f0f0f0' : '2px solid transparent',
                  color: bgSource === 'local' ? '#f0f0f0' : '#777',
                }}
              >
                本地素材 ({localBgs.length})
              </button>
            </div>

            {bgSource === 'builtin' ? (
              <>
                <div style={{ display: 'flex', gap: 6 }}>
                  <select
                    className="zato-select"
                    style={{ width: 92 }}
                    value={bgCategory}
                    onChange={(e) => setBgCategory(e.target.value)}
                  >
                    <option value="全部">全部</option>
                    <option value="背景">背景</option>
                    <option value="CG">CG</option>
                  </select>
                  <div style={{ position: 'relative', flex: 1 }}>
                    <Search
                      size={12}
                      style={{
                        position: 'absolute',
                        left: 8,
                        top: '50%',
                        transform: 'translateY(-50%)',
                        color: '#666',
                      }}
                    />
                    <input
                      type="text"
                      className="zato-input"
                      style={{ paddingLeft: 26 }}
                      placeholder="按名称搜索背景"
                      value={bgQuery}
                      onChange={(e) => setBgQuery(e.target.value)}
                    />
                  </div>
                </div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(2, 1fr)',
                    gap: 6,
                    maxHeight: 220,
                    overflowY: 'auto',
                  }}
                >
                  {filteredBgs.map((bg) => {
                    const active = scene.bgAssetId === bg.id;
                    return (
                      <button
                        key={bg.id}
                        type="button"
                        onClick={() => updateScene({ bgAssetId: bg.id })}
                        style={{
                          border: active ? '1px solid #f0f0f0' : '1px solid #262626',
                          background: '#060606',
                          padding: 4,
                          textAlign: 'left',
                        }}
                      >
                        <img
                          src={assetSrc(bg)}
                          alt={bg.name}
                          style={{
                            width: '100%',
                            aspectRatio: '16 / 9',
                            objectFit: 'cover',
                            display: 'block',
                          }}
                        />
                        <div
                          style={{
                            fontSize: 11,
                            marginTop: 4,
                            color: active ? '#fff' : '#aaa',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {bg.name}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 6 }}>
                {localBgs.length === 0 ? (
                  <div style={{ gridColumn: '1 / -1', fontSize: 12, color: '#666', padding: 12, textAlign: 'center' }}>
                    暂无本地背景，请点击上方上传
                  </div>
                ) : (
                  localBgs.map((bg) => (
                    <LocalAssetTile
                      key={bg.id}
                      active={scene.bgAssetId === bg.id}
                      label={bg.name}
                      src={assetSrc(bg)}
                      imageStyle={{ width: '100%', aspectRatio: '16 / 9', objectFit: 'cover', display: 'block' }}
                      onClick={() => updateScene({ bgAssetId: bg.id })}
                      onDelete={() => handleDeleteAsset(bg)}
                    />
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 立绘图层 */}
      <div className="inspector-section">
        <div className="inspector-section-header">
          <span>立绘 ({scene.sprites.length})</span>
          <div style={{ display: 'flex', gap: 4 }}>
            {scene.sprites.length > 0 && (
              <button
                type="button"
                className="zato-btn zato-btn-danger"
                style={{ padding: '3px 7px', fontSize: 11 }}
                title="清除当前分镜所有立绘"
                onClick={() => updateScene({ sprites: [] })}
              >
                清空
              </button>
            )}
            <button
              type="button"
              className="zato-btn"
              style={{ padding: '3px 8px', fontSize: 12 }}
              onClick={() => addSpriteLayer()}
            >
              <Plus size={12} /> 添加立绘
            </button>
          </div>
        </div>
        <div className="inspector-section-body">
          {scene.sprites.length === 0 ? (
            <div style={{ fontSize: 12, color: '#777', textAlign: 'center', padding: '4px 0' }}>
              当前分镜暂无立绘，可直接点击下方角色立绘或“添加立绘”放置
            </div>
          ) : (
            <>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {scene.sprites.map((sp, idx) => {
                  const selected = activeSprite?.id === sp.id;
                  return (
                    <div
                      key={sp.id}
                      onClick={() => setActiveSpriteId(sp.id)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '6px 8px',
                        border: selected ? '1px solid #d8d8d8' : '1px solid #242424',
                        background: selected ? '#161616' : '#080808',
                        cursor: 'pointer',
                      }}
                    >
                      <span
                        style={{
                          fontSize: 12,
                          color: sp.visible ? '#eee' : '#666',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {idx + 1}. {sp.name}
                        {sp.silhouette && (
                          <span className="mono" style={{ marginLeft: 5, fontSize: 10, color: '#d6b66f' }}>
                            [剪影]
                          </span>
                        )}
                      </span>
                      <div
                        style={{ display: 'flex', gap: 2 }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          className={`zato-btn mono ${sp.silhouette ? 'zato-btn-primary' : ''}`}
                          style={{ padding: '2px 5px', fontSize: 10 }}
                          title={sp.silhouette ? '解除剪影模式' : '切换剪影黑影遮罩'}
                          onClick={() =>
                            updateScene({
                              sprites: scene.sprites.map((x) =>
                                x.id === sp.id ? { ...x, silhouette: !x.silhouette } : x
                              ),
                            })
                          }
                        >
                          影
                        </button>
                        <button
                          type="button"
                          className="zato-btn"
                          style={{ padding: 3 }}
                          title={sp.visible ? '隐藏' : '显示'}
                          onClick={() =>
                            updateScene({
                              sprites: scene.sprites.map((x) =>
                                x.id === sp.id ? { ...x, visible: !x.visible } : x
                              ),
                            })
                          }
                        >
                          {sp.visible ? <Eye size={12} /> : <EyeOff size={12} />}
                        </button>
                        <button
                          type="button"
                          className="zato-btn"
                          style={{ padding: 3 }}
                          disabled={idx === 0}
                          onClick={() => moveSpriteLayer(idx, -1)}
                        >
                          <ArrowUp size={12} />
                        </button>
                        <button
                          type="button"
                          className="zato-btn"
                          style={{ padding: 3 }}
                          disabled={idx === scene.sprites.length - 1}
                          onClick={() => moveSpriteLayer(idx, 1)}
                        >
                          <ArrowDown size={12} />
                        </button>
                        <button
                          type="button"
                          className="zato-btn zato-btn-danger"
                          style={{ padding: 3 }}
                          onClick={() =>
                            updateScene({
                              sprites: scene.sprites.filter((x) => x.id !== sp.id),
                            })
                          }
                        >
                          <X size={12} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {onPropagateSpritesForward && (
                <button
                  type="button"
                  className="zato-btn"
                  style={{ width: '100%', fontSize: 11, justifyContent: 'space-between' }}
                  onClick={() => {
                    onPropagateSpritesForward();
                    setPropHint('已同步至本节点后续分镜');
                    window.setTimeout(() => setPropHint(''), 2200);
                  }}
                >
                  <span>将当前分镜立绘应用到后续分镜</span>
                  <span className="mono" style={{ color: '#76b88e' }}>
                    {propHint || '↓'}
                  </span>
                </button>
              )}

              {onPropagateSpritesChapterForward && (
                <button
                  type="button"
                  className="zato-btn"
                  style={{ width: '100%', fontSize: 11, justifyContent: 'space-between' }}
                  onClick={() => {
                    const count = onPropagateSpritesChapterForward();
                    setChapterPropHint(
                      count ? `已同步至本章节 ${count} 个后续节点` : '本章节没有后续节点'
                    );
                    window.setTimeout(() => setChapterPropHint(''), 2600);
                  }}
                >
                  <span>将当前立绘应用到本章节后续全部分镜</span>
                  <span className="mono" style={{ color: '#76b88e' }}>
                    {chapterPropHint || '↓'}
                  </span>
                </button>
              )}

              {activeSprite && (
                <div
                  style={{
                    borderTop: '1px solid #242424',
                    paddingTop: 10,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                  }}
                >
                  <div style={{ fontSize: 12, color: '#bbb' }}>当前立绘设置</div>
                  <input
                    type="text"
                    className="zato-input"
                    value={activeSprite.name}
                    onChange={(e) => updateActiveSprite({ name: e.target.value })}
                  />

                  <input
                    ref={spriteActiveFileRef}
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      flashSpriteHint(`正在添加「${file.name}」…`);
                      const ok = await handleUpload(file, 'sprite', (id, name) => {
                        updateActiveSprite({ assetId: id, name });
                        setSpriteSource('local');
                      });
                      flashSpriteHint(ok ? `已添加「${file.name}」` : `添加失败：${file.name}`);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    className="zato-btn"
                    style={{ justifyContent: 'space-between' }}
                    onClick={() => {
                      flashSpriteHint('请选择一张 PNG / JPG 图片…');
                      spriteActiveFileRef.current?.click();
                    }}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Upload size={13} /> 上传透明立绘 PNG
                    </span>
                    <span className="mono" style={{ fontSize: 11, color: '#777' }}>
                      ↗
                    </span>
                  </button>
                  {spriteHint && (
                    <div className="mono" style={{ fontSize: 11, color: '#76b88e' }}>
                      {spriteHint}
                    </div>
                  )}

                  <div>
                    <div style={{ fontSize: 12, color: '#8c8c8c', marginBottom: 4 }}>
                      快捷位置
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)' }}>
                      {(['left', 'center', 'right'] as const).map((pos) => (
                        <button
                          key={pos}
                          type="button"
                          className={`zato-btn ${activeSprite.quickPos === pos ? 'zato-btn-primary' : ''}`}
                          onClick={() => updateActiveSprite({ quickPos: pos })}
                        >
                          {pos === 'left' ? '左' : pos === 'center' ? '中' : '右'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <RangeControl
                    label="缩放"
                    value={activeSprite.scale}
                    min={20}
                    max={250}
                    unit="%"
                    defaultValue={100}
                    onChange={(v) => updateActiveSprite({ scale: v })}
                  />
                  <RangeControl
                    label="水平微调"
                    value={activeSprite.offsetX}
                    min={-700}
                    max={700}
                    unit="px"
                    defaultValue={0}
                    onChange={(v) => updateActiveSprite({ offsetX: v })}
                  />
                  <RangeControl
                    label="垂直微调"
                    value={activeSprite.offsetY}
                    min={-400}
                    max={400}
                    unit="px"
                    defaultValue={0}
                    onChange={(v) => updateActiveSprite({ offsetY: v })}
                  />

                  <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#ccc', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={activeSprite.flipX}
                        onChange={(e) => updateActiveSprite({ flipX: e.target.checked })}
                      />
                      水平翻转
                    </label>
                    <label
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        fontSize: 12,
                        color: activeSprite.silhouette ? '#d6b66f' : '#ccc',
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(activeSprite.silhouette)}
                        onChange={(e) => updateActiveSprite({ silhouette: e.target.checked })}
                      />
                      剪影模式（黑影遮罩）
                    </label>
                  </div>
                </div>
              )}
            </>
          )}

          {/* Always-visible Sprite Library (adds layer if none, swaps activeSprite if present) */}
          <div style={{ display: 'grid', gridTemplateColumns: builtinSprites.length > 0 ? '1fr 1fr' : '1fr', borderBottom: '1px solid #252525', marginTop: 4 }}>
            <button
              type="button"
              onClick={() => setSpriteSource('builtin')}
              style={{
                display: builtinSprites.length > 0 ? undefined : 'none',
                padding: '5px 0',
                fontSize: 12,
                borderBottom: spriteSource === 'builtin' ? '2px solid #f0f0f0' : '2px solid transparent',
                color: spriteSource === 'builtin' ? '#f0f0f0' : '#777',
              }}
            >
              内置立绘 ({builtinSprites.length})
            </button>
            <button
              type="button"
              onClick={() => setSpriteSource('local')}
              style={{
                padding: '5px 0',
                fontSize: 12,
                borderBottom: spriteSource === 'local' ? '2px solid #f0f0f0' : '2px solid transparent',
                color: spriteSource === 'local' ? '#f0f0f0' : '#777',
              }}
            >
              本地立绘 ({localSprites.length})
            </button>
          </div>

          {spriteSource === 'builtin' ? (
            <>
              <div style={{ display: 'flex', gap: 6 }}>
                <select
                  className="zato-select"
                  style={{ width: 112 }}
                  value={spriteCategory}
                  onChange={(e) => setSpriteCategory(e.target.value)}
                >
                  {spriteCategories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  className="zato-input"
                  placeholder="搜索角色/表情"
                  value={spriteQuery}
                  onChange={(e) => setSpriteQuery(e.target.value)}
                />
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(3, 1fr)',
                  gap: 6,
                  maxHeight: 210,
                  overflowY: 'auto',
                }}
              >
                {filteredSprites.map((sp) => {
                  const selected = activeSprite?.assetId === sp.id;
                  return (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() =>
                        activeSprite
                          ? updateActiveSprite({ assetId: sp.id, name: sp.name })
                          : addSpriteLayer(sp.id, sp.name)
                      }
                      style={{
                        border: selected ? '1px solid #f0f0f0' : '1px solid #262626',
                        background: '#070707',
                        padding: 4,
                        textAlign: 'center',
                      }}
                    >
                      <img
                        src={assetSrc(sp)}
                        alt={sp.name}
                        style={{
                          width: '100%',
                          height: 76,
                          objectFit: 'contain',
                          display: 'block',
                        }}
                      />
                      <div
                        style={{
                          fontSize: 10,
                          marginTop: 3,
                          color: selected ? '#fff' : '#999',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {sp.name}
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <>
              <input
                ref={spriteLibraryFileRef}
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  flashSpriteHint(`正在添加「${file.name}」…`);
                  const ok = await handleUpload(file, 'sprite', (id, name) => {
                    if (activeSprite) updateActiveSprite({ assetId: id, name });
                    else addSpriteLayer(id, name);
                    setSpriteSource('local');
                  });
                  flashSpriteHint(ok ? `已添加「${file.name}」` : `添加失败：${file.name}`);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                className="zato-btn"
                style={{ justifyContent: 'space-between' }}
                onClick={() => {
                  flashSpriteHint('请选择一张 PNG / JPG 图片…');
                  spriteLibraryFileRef.current?.click();
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Upload size={13} /> 上传新立绘图片
                </span>
                <span className="mono" style={{ fontSize: 11, color: '#777' }}>
                  ↗
                </span>
              </button>
              {spriteHint && (
                <div className="mono" style={{ fontSize: 11, color: '#76b88e' }}>
                  {spriteHint}
                </div>
              )}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
                {localSprites.map((sp) => (
                  <LocalAssetTile
                    key={sp.id}
                    active={activeSprite?.assetId === sp.id}
                    label={sp.name}
                    src={assetSrc(sp)}
                    imageStyle={{ width: '100%', height: 76, objectFit: 'contain', display: 'block' }}
                    onClick={() =>
                      activeSprite
                        ? updateActiveSprite({ assetId: sp.id, name: sp.name })
                        : addSpriteLayer(sp.id, sp.name)
                    }
                    onDelete={() => handleDeleteAsset(sp)}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* 右下头像 */}
      <div className="inspector-section">
        <div className="inspector-section-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span>对话头像框</span>
            {!scene.avatarEnabled && (
              <span className="mono" style={{ fontSize: 10, color: '#777' }}>
                (不加)
              </span>
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {scene.avatarEnabled && (
              <button
                type="button"
                className="zato-btn"
                style={{ padding: '2px 7px', fontSize: 11, color: '#ccc' }}
                title="当前分镜不显示头像框"
                onClick={() => updateScene({ avatarEnabled: false })}
              >
                不加头像
              </button>
            )}
            <SwitchControl
              checked={scene.avatarEnabled}
              onChange={(v) => updateScene({ avatarEnabled: v })}
            />
          </div>
        </div>
        {!scene.avatarEnabled ? (
          <div className="inspector-section-body">
            <div style={{ fontSize: 12, color: '#777', lineHeight: 1.5 }}>
              当前分镜已设为<strong style={{ color: '#bbb' }}>不加头像</strong>
              （对话文字自动左对齐）。可点击右上角开关随时启用。
            </div>
            {(onPropagateAvatarForward || onDisableAllAvatars) && (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {onPropagateAvatarForward && (
                  <button
                    type="button"
                    className="zato-btn"
                    style={{ flex: 1, fontSize: 11, justifyContent: 'space-between' }}
                    onClick={() => {
                      onPropagateAvatarForward();
                      setAvatarSyncHint('后续分镜已同步不加头像');
                      window.setTimeout(() => setAvatarSyncHint(''), 2200);
                    }}
                  >
                    <span>后续分镜也不加头像</span>
                    <span className="mono" style={{ color: '#76b88e' }}>
                      {avatarSyncHint || '↓'}
                    </span>
                  </button>
                )}
                {onDisableAllAvatars && (
                  <button
                    type="button"
                    className="zato-btn"
                    style={{ fontSize: 11, color: '#d6b66f' }}
                    onClick={() => {
                      onDisableAllAvatars();
                      setAvatarSyncHint('本幕已全不加头像');
                      window.setTimeout(() => setAvatarSyncHint(''), 2200);
                    }}
                  >
                    整幕不加头像
                  </button>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="inspector-section-body">
            <input
              ref={avatarFileRef}
              type="file"
              accept="image/*"
              style={{ display: 'none' }}
              onChange={(e) => {
                handleUpload(e.target.files?.[0], 'avatar', (id) => {
                  updateScene({ avatarAssetId: id, avatarEnabled: true });
                  setAvatarSource('local');
                });
                e.target.value = '';
              }}
            />
            <button
              type="button"
              className="zato-btn"
              style={{ justifyContent: 'space-between' }}
              onClick={() => avatarFileRef.current?.click()}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Upload size={13} /> 上传自定义头像
              </span>
              <span className="mono" style={{ fontSize: 11, color: '#777' }}>
                ↗
              </span>
            </button>

            {(onPropagateAvatarForward || onDisableAllAvatars) && (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {onPropagateAvatarForward && (
                  <button
                    type="button"
                    className="zato-btn"
                    style={{ flex: 1, fontSize: 11, justifyContent: 'space-between' }}
                    onClick={() => {
                      onPropagateAvatarForward();
                      setAvatarSyncHint('已同步至后续分镜');
                      window.setTimeout(() => setAvatarSyncHint(''), 2200);
                    }}
                  >
                    <span>应用头像设置到后续分镜</span>
                    <span className="mono" style={{ color: '#76b88e' }}>
                      {avatarSyncHint || '↓'}
                    </span>
                  </button>
                )}
                {onDisableAllAvatars && (
                  <button
                    type="button"
                    className="zato-btn"
                    style={{ fontSize: 11, color: '#d6b66f' }}
                    onClick={() => {
                      onDisableAllAvatars();
                      setAvatarSyncHint('本幕已全不加头像');
                      window.setTimeout(() => setAvatarSyncHint(''), 2200);
                    }}
                  >
                    整幕不加头像
                  </button>
                )}
              </div>
            )}

            <div>
              <div style={{ fontSize: 12, color: '#8c8c8c', marginBottom: 4 }}>
                头像位置
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
                <button
                  type="button"
                  className={`zato-btn ${scene.avatarPosition === 'left' ? 'zato-btn-primary' : ''}`}
                  onClick={() => updateScene({ avatarPosition: 'left' })}
                >
                  左下
                </button>
                <button
                  type="button"
                  className={`zato-btn ${scene.avatarPosition === 'right' ? 'zato-btn-primary' : ''}`}
                  onClick={() => updateScene({ avatarPosition: 'right' })}
                >
                  右下
                </button>
              </div>
            </div>

            <RangeControl
              label="尺寸"
              value={scene.avatarSize}
              min={90}
              max={230}
              unit="px"
              defaultValue={170}
              onChange={(v) => updateScene({ avatarSize: v })}
            />

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: 12,
                  color: scene.avatarSilhouette ? '#d6b66f' : '#ccc',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={Boolean(scene.avatarSilhouette)}
                  onChange={(e) => updateScene({ avatarSilhouette: e.target.checked })}
                />
                头像剪影遮罩 (？？？)
              </label>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: builtinAvatars.length > 0 ? '1fr 1fr' : '1fr', borderBottom: '1px solid #252525' }}>
              <button
                type="button"
                onClick={() => setAvatarSource('builtin')}
                style={{
                  display: builtinAvatars.length > 0 ? undefined : 'none',
                  padding: '5px 0',
                  fontSize: 12,
                  borderBottom: avatarSource === 'builtin' ? '2px solid #f0f0f0' : '2px solid transparent',
                  color: avatarSource === 'builtin' ? '#f0f0f0' : '#777',
                }}
              >
                内置头像 ({builtinAvatars.length})
              </button>
              <button
                type="button"
                onClick={() => setAvatarSource('local')}
                style={{
                  padding: '5px 0',
                  fontSize: 12,
                  borderBottom: avatarSource === 'local' ? '2px solid #f0f0f0' : '2px solid transparent',
                  color: avatarSource === 'local' ? '#f0f0f0' : '#777',
                }}
              >
                本地头像 ({localAvatars.length})
              </button>
            </div>

            {avatarSource === 'builtin' ? (
              <>
                <select
                  className="zato-select"
                  value={avatarCategory}
                  onChange={(e) => setAvatarCategory(e.target.value)}
                >
                  {avatarCategories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(3, 1fr)',
                    gap: 6,
                    maxHeight: 190,
                    overflowY: 'auto',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => updateScene({ avatarEnabled: false })}
                    style={{
                      border: '1px dashed #3d3d3d',
                      background: '#070707',
                      padding: 4,
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      minHeight: 74,
                      color: '#999',
                    }}
                  >
                    <span className="mono" style={{ fontSize: 15, color: '#777' }}>
                      ∅
                    </span>
                    <div style={{ fontSize: 10, marginTop: 4, color: '#aaa' }}>
                      无头像 (不加)
                    </div>
                  </button>
                  {filteredAvatars.map((av) => {
                    const selected = scene.avatarAssetId === av.id;
                    const isLocal = av.id.startsWith('local:');
                    return (
                      <LocalAssetTile
                        key={av.id}
                        active={selected}
                        label={av.name}
                        src={assetSrc(av)}
                        imageStyle={{ width: '100%', aspectRatio: '1 / 1', display: 'block' }}
                        onClick={() =>
                          updateScene({ avatarAssetId: av.id, avatarEnabled: true })
                        }
                        onDelete={
                          isLocal
                            ? () => handleDeleteAsset(av)
                            : () => undefined
                        }
                      />
                    );
                  })}
                </div>
              </>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
                {localAvatars.map((av) => (
                  <button
                    key={av.id}
                    type="button"
                    onClick={() =>
                      updateScene({ avatarAssetId: av.id, avatarEnabled: true })
                    }
                    style={{
                      border: scene.avatarAssetId === av.id ? '1px solid #f0f0f0' : '1px solid #262626',
                      padding: 4,
                    }}
                  >
                    <img
                      src={assetSrc(av)}
                      alt={av.name}
                      style={{ width: '100%', aspectRatio: '1 / 1', objectFit: 'cover' }}
                    />
                    <div style={{ fontSize: 10, color: '#bbb' }}>{av.name}</div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

interface LocalAssetTileProps {
  active: boolean;
  label: string;
  src: string;
  imageStyle: React.CSSProperties;
  onClick: () => void;
  onDelete: () => void;
}

const LocalAssetTile: React.FC<LocalAssetTileProps> = ({
  active,
  label,
  src,
  imageStyle,
  onClick,
  onDelete,
}) => (
  <div style={{ position: 'relative' }}>
    <button
      type="button"
      onClick={onClick}
      style={{
        width: '100%',
        border: active ? '1px solid #f0f0f0' : '1px solid #262626',
        background: '#060606',
        padding: 4,
        textAlign: 'left',
      }}
    >
      <img src={src} alt={label} style={imageStyle} />
      <div
        style={{
          fontSize: 11,
          marginTop: 4,
          color: active ? '#fff' : '#aaa',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}
      >
        {label}
      </div>
    </button>
    <button
      type="button"
      title="删除该素材（连同 media/ 中的文件）"
      onClick={(e) => {
        e.stopPropagation();
        onDelete();
      }}
      style={{
        position: 'absolute',
        top: 2,
        right: 2,
        width: 18,
        height: 18,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(0,0,0,0.74)',
        border: '1px solid #3a3a3a',
        color: '#cf6a6a',
        fontSize: 13,
        lineHeight: 1,
        cursor: 'pointer',
      }}
    >
      ×
    </button>
  </div>
);
