import React from 'react';
import { Trash2, X } from 'lucide-react';
import { assetSrc, countAssetUsage } from '../engine/assetStore';
import { StoryProject } from '../types/story';

function formatBytes(bytes?: number): string {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

interface AssetManagerModalProps {
  project: StoryProject;
  onDeleteLocalAsset: (id: string) => void;
  onClose: () => void;
}

export const AssetManagerModal: React.FC<AssetManagerModalProps> = ({
  project,
  onDeleteLocalAsset,
  onClose,
}) => {
  const assets = Object.values(project.localAssets);

  const countUsage = (assetId: string): number => countAssetUsage(project, assetId);

  const handleDelete = (id: string, name: string) => {
    const used = countUsage(id);
    const message =
      used > 0
        ? `「${name}」正被 ${used} 处引用。\n删除后这些引用会被清空（背景变空、立绘移除），图片文件也会一并删除。\n\n确定删除？`
        : `删除素材「${name}」？图片文件会一并从 media/ 目录移除。`;
    if (!window.confirm(message)) return;
    onDeleteLocalAsset(id);
  };

  return (
    <div className="zato-modal-backdrop" onClick={onClose}>
      <div
        className="zato-modal-panel"
        style={{ width: 'min(660px, 100%)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '14px 18px',
            borderBottom: '1px solid #252525',
          }}
        >
          <div>
            <div style={{ fontSize: 16, fontWeight: 500 }}>本地素材管理</div>
            <div style={{ fontSize: 12, color: '#777' }}>
              共 {assets.length} 项本地上传素材，图片以独立文件存放在项目的 media/ 目录，工程里只记录相对路径。
            </div>
          </div>
          <button type="button" className="zato-btn" onClick={onClose}>
            关闭 <X size={13} />
          </button>
        </div>

        <div style={{ padding: 18, overflowY: 'auto' }}>
          {assets.length === 0 ? (
            <div
              style={{
                padding: 36,
                textAlign: 'center',
                border: '1px solid #222',
                color: '#666',
                fontSize: 13,
              }}
            >
              暂无本地素材。在“场景编辑 → 素材”中上传背景、立绘或头像后将显示在此处。
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
              {assets.map((ast) => {
                const used = countUsage(ast.id);
                return (
                  <div
                    key={ast.id}
                    style={{
                      border: '1px solid #282828',
                      background: '#070707',
                      padding: 8,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 6,
                    }}
                  >
                    <img
                      src={assetSrc(ast)}
                      alt={ast.name}
                      style={{
                        width: '100%',
                        height: 92,
                        objectFit: 'contain',
                        background: '#040404',
                      }}
                    />
                    <div
                      style={{
                        fontSize: 12,
                        color: '#ddd',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {ast.name}
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
                      <span
                        className="mono"
                        style={{ fontSize: 10, color: '#777' }}
                        title={ast.path ?? '内嵌在工程文件中'}
                      >
                        {ast.kind} · 引用 {used}
                        {ast.size ? ` · ${formatBytes(ast.size)}` : ''}
                      </span>
                      <button
                        type="button"
                        className="zato-btn zato-btn-danger"
                        style={{ padding: 4 }}
                        title={used > 0 ? `删除素材（将同时清空 ${used} 处引用）` : '删除素材'}
                        onClick={() => handleDelete(ast.id, ast.name)}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
