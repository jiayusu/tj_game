import React from 'react';
import {
  ArrowUpRight,
  Database,
  GitBranch,
  HelpCircle,
  Play,
  Redo2,
  Undo2,
} from 'lucide-react';
import { SaveStatus } from '../store/useProjectStore';
import { WorkspaceMode } from '../types/story';

interface HeaderBarProps {
  projectTitle: string;
  onChangeTitle: (title: string) => void;
  saveStatus: SaveStatus;
  lastSavedAt?: number | null;
  saveError?: string | null;
  onSaveNow?: () => void;
  mode: WorkspaceMode;
  onChangeMode: (mode: WorkspaceMode) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  variableCount: number;
  onOpenVariables: () => void;
  onOpenPlaytest: () => void;
  onOpenTutorial: () => void;
  onOpenExport: () => void;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  projectTitle,
  onChangeTitle,
  saveStatus,
  lastSavedAt = null,
  saveError = null,
  onSaveNow,
  mode,
  onChangeMode,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  variableCount,
  onOpenVariables,
  onOpenPlaytest,
  onOpenTutorial,
  onOpenExport,
}) => {
  const saveLabel =
    saveStatus === 'saving'
      ? '保存中…'
      : saveStatus === 'conflict'
      ? '存档已被其他窗口更新 · 点此重新加载'
      : saveStatus === 'error'
      ? '保存失败 · 点此重试'
      : lastSavedAt
      ? `已保存 ${new Date(lastSavedAt).toLocaleTimeString('zh-CN', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })}`
      : '已自动保存';

  return (
    <header
      style={{
        height: 52,
        borderBottom: '1px solid #252525',
        background: '#070707',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 16px',
        gap: 12,
        flexShrink: 0,
      }}
    >
      {/* Left Brand + Auto-save + Project Title */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
        <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.05 }}>
          <span
            className="display-font"
            style={{ fontSize: 18, letterSpacing: 1.5, color: '#ffffff' }}
          >
            Z.A.T.O.
          </span>
          <span
            className="mono"
            style={{ fontSize: 9, letterSpacing: 1.8, color: '#7c7c7c' }}
          >
            BRANCH STUDIO
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            if (saveStatus === 'conflict') {
              window.location.reload();
              return;
            }
            onSaveNow?.();
          }}
          title={
            saveStatus === 'conflict'
              ? `磁盘上的存档比当前页面新：${saveError ?? ''}（点击重新加载以载入最新存档）`
              : saveStatus === 'error'
              ? `无法写入 saves/project.json：${saveError ?? '未知错误'}（需要 npm run dev 启动本地服务）`
              : '点击立即保存到 saves/project.json'
          }
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            fontSize: 12,
            color:
              saveStatus === 'saved'
                ? '#8c8c8c'
                : saveStatus === 'error' || saveStatus === 'conflict'
                ? '#cf6a6a'
                : '#d6b66f',
            whiteSpace: 'nowrap',
            background: 'transparent',
            border: 'none',
            padding: 0,
            cursor: onSaveNow ? 'pointer' : 'default',
          }}
        >
          <span>{saveStatus === 'error' || saveStatus === 'conflict' ? '✕' : '•'}</span>
          <span>{saveLabel}</span>
        </button>

        <input
          type="text"
          className="zato-input"
          value={projectTitle}
          onChange={(e) => onChangeTitle(e.target.value)}
          aria-label="作品标题"
          style={{
            width: 210,
            padding: '4px 8px',
            fontSize: 13,
            background: '#0b0b0b',
            borderColor: '#222',
          }}
        />
      </div>

      {/* Center Mode Switcher */}
      <div style={{ display: 'flex', alignItems: 'center' }}>
        {(
          [
            { id: 'graph', label: '分支图谱' },
            { id: 'scene', label: '场景编辑' },
            { id: 'title', label: '章节标题' },
          ] as const
        ).map((item) => {
          const active = mode === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeMode(item.id)}
              className={`zato-btn ${active ? 'zato-btn-primary' : ''}`}
              style={{
                padding: '5px 14px',
                fontSize: 13,
                borderColor: active ? '#e5e5e5' : '#262626',
              }}
            >
              {item.id === 'graph' && <GitBranch size={13} />}
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Right Tools */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <button
          type="button"
          className="zato-btn"
          style={{ padding: '6px 8px' }}
          disabled={!canUndo}
          onClick={onUndo}
          title="撤销 (Ctrl+Z)"
        >
          <Undo2 size={14} />
        </button>
        <button
          type="button"
          className="zato-btn"
          style={{ padding: '6px 8px' }}
          disabled={!canRedo}
          onClick={onRedo}
          title="重做 (Ctrl+Y)"
        >
          <Redo2 size={14} />
        </button>

        <div style={{ width: 1, height: 18, background: '#262626', margin: '0 2px' }} />

        <button
          type="button"
          className="zato-btn"
          onClick={onOpenVariables}
          title="管理故事变量与标记"
        >
          <Database size={13} /> 变量 <span className="mono">({variableCount})</span>
        </button>

        <button
          type="button"
          className="zato-btn zato-btn-primary"
          onClick={onOpenPlaytest}
        >
          <Play size={13} fill="currentColor" /> 试玩作品
        </button>

        <button type="button" className="zato-btn" onClick={onOpenTutorial}>
          <HelpCircle size={13} /> 使用教程
        </button>

        <button
          type="button"
          className="zato-btn"
          style={{ borderColor: '#d0d0d0', padding: '6px 14px' }}
          onClick={onOpenExport}
        >
          导出 <ArrowUpRight size={13} />
        </button>
      </div>
    </header>
  );
};
