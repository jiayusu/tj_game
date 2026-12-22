import React, { useRef, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, RotateCcw, X } from 'lucide-react';
import { renderSceneToCanvas, renderTitleCardToCanvas } from '../engine/ditherRenderer';
import { generatePlayableHtml } from '../engine/htmlExporter';
import { inlineProjectAssets, migrateInlineAssetsToFiles } from '../engine/assetStore';
import { buildInitialVarMap, interpolateText } from '../engine/expressionEval';
import { StoryNode, StoryProject } from '../types/story';

interface ExportModalProps {
  project: StoryProject;
  currentNode: StoryNode | null;
  onImportProject: (project: StoryProject) => void;
  onResetToSample: () => void;
  onResetToImported: () => void;
  onApplyOriginalLook: () => void;
  onClose: () => void;
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const ExportModal: React.FC<ExportModalProps> = ({
  project,
  currentNode,
  onImportProject,
  onResetToSample,
  onResetToImported,
  onApplyOriginalLook,
  onClose,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState('');

  const exportCurrentPng = (transparentTitle = false) => {
    if (!currentNode) return;
    const off = document.createElement('canvas');
    if (currentNode.type === 'title') {
      renderTitleCardToCanvas(off, currentNode.titleData, transparentTitle);
    } else {
      const vars = buildInitialVarMap(project.variables);
      const resolved = interpolateText(
        currentNode.sceneData.dialogueText,
        vars,
        project.variables
      );
      renderSceneToCanvas(off, currentNode.sceneData, {
        project,
        resolvedText: resolved,
      });
    }
    off.toBlob((blob) => {
      if (!blob) return;
      const prefix = transparentTitle
        ? 'title-transparent'
        : currentNode.type === 'title'
        ? 'chapter-title'
        : 'scene';
      downloadBlob(blob, `${prefix}-${Date.now()}.png`);
      setStatus('已导出 1280 × 720 PNG 图片');
    }, 'image/png');
  };

  const exportProjectJson = async () => {
    setStatus('正在把 media/ 里的素材打包进工程文件…');
    try {
      // Portable bundle: images are inlined so the file works on another machine.
      const portable = await inlineProjectAssets(project);
      const json = JSON.stringify(portable, null, 2);
      const blob = new Blob([json], { type: 'application/json' });
      downloadBlob(
        blob,
        `${(project.title || 'zato-project').replace(/[^\w\u4e00-\u9fa5-]+/g, '_')}.zato-branch.json`
      );
      setStatus('已导出完整工程文件（素材已内嵌，可直接在另一台机器打开）');
    } catch (err) {
      setStatus(`导出失败：${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const exportPlayableHtml = async () => {
    setStatus('正在内嵌素材并打包…');
    try {
      const html = await generatePlayableHtml(project);
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      downloadBlob(
        blob,
        `${(project.title || 'zato-vn').replace(/[^\w\u4e00-\u9fa5-]+/g, '_')}.html`
      );
      setStatus('已打包可离线运行的单文件 HTML 分支游戏');
    } catch (err) {
      setStatus(`打包失败：${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleImportFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as StoryProject;
      if (!parsed || !parsed.nodes || !parsed.startNodeId) {
        setStatus('无效的工程 JSON 格式');
        return;
      }
      // Inline assets from older exports are moved into media/ files.
      const { project: nextProject, migrated: count, failed } =
        await migrateInlineAssetsToFiles(parsed);
      onImportProject(nextProject);
      setStatus(
        count > 0
          ? `工程导入成功，${count} 项内嵌素材已转存为 media/ 文件${failed ? `（${failed} 项失败）` : ''}`
          : '工程导入成功'
      );
      window.setTimeout(onClose, 900);
    } catch {
      setStatus('解析工程文件失败');
    }
  };

  const canExportPng =
    currentNode && (currentNode.type === 'title' || currentNode.type === 'scene' || currentNode.type === 'ending');

  return (
    <div className="zato-modal-backdrop" onClick={onClose}>
      <div
        className="zato-modal-panel"
        style={{ width: 'min(540px, 100%)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '16px 20px',
            borderBottom: '1px solid #252525',
          }}
        >
          <span style={{ fontSize: 17, fontWeight: 500 }}>保存与导出</span>
          <button
            type="button"
            onClick={onClose}
            style={{ fontSize: 13, color: '#aaa', display: 'flex', alignItems: 'center', gap: 6 }}
          >
            关闭 <X size={14} />
          </button>
        </div>

        <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ fontSize: 13, color: '#999', marginBottom: 4 }}>
            选择适合这次创作的导出格式。
          </div>

          <button
            type="button"
            disabled={!canExportPng}
            onClick={() => exportCurrentPng(false)}
            className="zato-btn"
            style={{
              padding: '13px 16px',
              justifyContent: 'space-between',
              textAlign: 'left',
            }}
          >
            <div>
              <div style={{ fontSize: 15 }}>当前画面 PNG</div>
              <div className="mono" style={{ fontSize: 11, color: '#777', marginTop: 2 }}>
                1280 × 720 · 导出当前选中节点的渲染画面
              </div>
            </div>
            <ArrowUpRight size={15} style={{ color: '#999' }} />
          </button>

          <button
            type="button"
            disabled={!currentNode || currentNode.type !== 'title'}
            onClick={() => exportCurrentPng(true)}
            className="zato-btn"
            style={{
              padding: '13px 16px',
              justifyContent: 'space-between',
              textAlign: 'left',
            }}
          >
            <div>
              <div style={{ fontSize: 15 }}>透明标题 PNG</div>
              <div style={{ fontSize: 11, color: '#777', marginTop: 2 }}>
                保留透明背景 · 仅在选中章节标题节点时可用
              </div>
            </div>
            <ArrowUpRight size={15} style={{ color: '#999' }} />
          </button>

          <button
            type="button"
            onClick={exportPlayableHtml}
            className="zato-btn zato-btn-primary"
            style={{
              padding: '13px 16px',
              justifyContent: 'space-between',
              textAlign: 'left',
            }}
          >
            <div>
              <div style={{ fontSize: 15 }}>可游玩分支 HTML</div>
              <div style={{ fontSize: 11, opacity: 0.78, marginTop: 2 }}>
                打包完整对话分支、变量条件、存档系统与滤镜渲染引擎 · 单文件离线运行
              </div>
            </div>
            <ArrowUpRight size={15} />
          </button>

          <button
            type="button"
            onClick={exportProjectJson}
            className="zato-btn"
            style={{
              padding: '13px 16px',
              justifyContent: 'space-between',
              textAlign: 'left',
            }}
          >
            <div>
              <div style={{ fontSize: 15 }}>导出工程</div>
              <div style={{ fontSize: 11, color: '#777', marginTop: 2 }}>
                包含分支图谱、变量定义与本地上传素材 (.zato-branch.json)
              </div>
            </div>
            <ArrowUpRight size={15} style={{ color: '#999' }} />
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.zato-branch.json"
            style={{ display: 'none' }}
            onChange={(e) => {
              handleImportFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="zato-btn"
            style={{
              padding: '13px 16px',
              justifyContent: 'space-between',
              textAlign: 'left',
            }}
          >
            <div>
              <div style={{ fontSize: 15 }}>导入工程</div>
              <div style={{ fontSize: 11, color: '#777', marginTop: 2 }}>
                打开此前导出的 .zato-branch.json 工程文件
              </div>
            </div>
            <ArrowDownLeft size={15} style={{ color: '#999' }} />
          </button>

          <button
            type="button"
            onClick={() => {
              onResetToImported();
              setStatus('已重新载入完整导入剧情《方蓝：刺桐雨与冰城初雪》');
            }}
            className="zato-btn"
            style={{
              padding: '10px 16px',
              justifyContent: 'space-between',
              fontSize: 13,
              color: '#d6b66f',
            }}
          >
            <span>重新载入完整导入剧情（112 节点 / 四结局）</span>
            <RotateCcw size={13} />
          </button>

          <button
            type="button"
            onClick={() => {
              onApplyOriginalLook();
              setStatus('已把全部场景的调色/网点/压暗重置为「原图」（可用 Ctrl+Z 撤销）');
            }}
            className="zato-btn"
            style={{
              padding: '10px 16px',
              justifyContent: 'space-between',
              fontSize: 13,
              color: '#999',
            }}
          >
            <span>全部场景应用「原图」样式（关闭调色与网点）</span>
            <RotateCcw size={13} />
          </button>

          <button
            type="button"
            onClick={() => {
              onResetToSample();
              setStatus('已重置为极简 9 节点 Z.A.T.O. 示例工程');
            }}
            className="zato-btn"
            style={{
              padding: '10px 16px',
              justifyContent: 'space-between',
              fontSize: 13,
              color: '#999',
            }}
          >
            <span>切换为极简 9 节点 Z.A.T.O. 示例工程</span>
            <RotateCcw size={13} />
          </button>

          {status && (
            <div className="mono" style={{ fontSize: 12, color: '#76b88e', marginTop: 4 }}>
              • {status}
            </div>
          )}

          <div style={{ fontSize: 11, color: '#666', marginTop: 4 }}>
            所有图片处理、节点编辑与工程数据均在浏览器本地完成，建议定期导出工程备份。
          </div>
        </div>
      </div>
    </div>
  );
};
