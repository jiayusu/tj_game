import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';

interface TutorialModalProps {
  onLoadSample: () => void;
  onClose: () => void;
}

const SLIDES = [
  {
    code: '01',
    title: '构建故事分支图谱',
    desc: '在“分支图谱”视图中拖拽空白区域平移、滚轮缩放。你可以创建四种节点：章节标题 (TITLE)、对话场景 (SCENE)、条件分流 (COND) 和结局节点 (END)。拖拽节点右侧端口到另一节点即可连线，点击节点上的 + 号可直接生成继承当前画面的子场景。',
    tips: '双击图谱中的任意节点，即可直接进入对应的画面或标题精修界面。',
  },
  {
    code: '02',
    title: '章节标题与印刷质感',
    desc: '在“章节标题”模式中填写 Episode 编号与标题，即可实时生成 Z.A.T.O. 风格的高反差片头画面。通过“油墨磨损”和“水平错片”滑块，可以微调复古油印斑驳感与扫描错位质感，并支持导出透明背景 PNG。',
    tips: '标题节点也可以作为分支图谱中的起点或章节转场，试玩时点击画面即可推进到下一场景。',
  },
  {
    code: '03',
    title: '场景构图与十八种色彩网点滤镜',
    desc: '在“场景编辑 → 素材/样式”中，你可以切换“框内”电影信箱或“全屏”模式，自由叠加背景、多图层角色立绘（左/中/右位置、缩放与水平翻转）及角落对话头像，并在 18 种预设色谱间一键调色。',
    tips: '默认使用“原图”预设，画面不做任何调色；需要印刷质感时可叠加“网点颗粒”（4×4 有序抖动）与“色阶压缩”还原冻原冬夜的胶片颗粒。',
  },
  {
    code: '04',
    title: '玩家选项分支与场景沿用',
    desc: '在“内容与分支”中点击“添加玩家分支”，即可将当前场景转为多选分支节点。每个选项都可独立设置跳转目标、显示条件（支持锁定提示或隐藏）以及选中后的变量增减效果。',
    tips: '新增下游节点或点击“同步上游画面”时，编辑器会自动沿用上游节点的背景、立绘与滤镜配置，只需修改台词和表情即可。',
  },
  {
    code: '05',
    title: '变量系统与条件自动路由',
    desc: '点击顶栏“变量”管理数值、开关与文本变量。在对话正文或选项文本中使用 {{变量名}} 即可实时插值显示数值；使用“条件分流”节点可根据变量阈值自动分派至不同剧情线与多结局。',
    tips: '在试玩播放器中打开“变量监视”，可以实时观察每次选择带来的变量变化。',
  },
  {
    code: '06',
    title: '实时试玩与离线 HTML 打包导出',
    desc: '点击“试玩作品”可体验完整分支流程，底部与顶栏内置返回（回退上一步）、对话日志、自动播放、快进以及本地快存/快取功能。创作完成后，点击“导出 → 可游玩分支 HTML”即可生成完全离线可玩的单文件网页游戏。',
    tips: '所有编辑与本地上传的自定义图片都会自动保存在浏览器中，建议定期导出 .zato-branch.json 工程备份。',
  },
];

export const TutorialModal: React.FC<TutorialModalProps> = ({
  onLoadSample,
  onClose,
}) => {
  const [idx, setIdx] = useState(0);
  const slide = SLIDES[idx];

  return (
    <div className="zato-modal-backdrop" onClick={onClose}>
      <div
        className="zato-modal-panel"
        style={{ width: 'min(600px, 100%)' }}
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
          <span style={{ fontSize: 16, fontWeight: 500 }}>使用教程</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span className="mono" style={{ fontSize: 12, color: '#888' }}>
              0{idx + 1} / 0{SLIDES.length}
            </span>
            <button type="button" onClick={onClose}>
              <X size={15} />
            </button>
          </div>
        </div>

        <div style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
            <span className="mono" style={{ fontSize: 24, color: '#6c6c6c' }}>
              {slide.code}
            </span>
            <h3 style={{ margin: 0, fontSize: 18, fontWeight: 500 }}>
              {slide.title}
            </h3>
          </div>

          <p style={{ margin: 0, fontSize: 14, color: '#d4d4d4', lineHeight: 1.75 }}>
            {slide.desc}
          </p>

          <div
            style={{
              border: '1px solid #272727',
              background: '#070707',
              padding: '10px 12px',
              fontSize: 12,
              color: '#9a9a9a',
            }}
          >
            <span className="mono" style={{ color: '#d6b66f', marginRight: 6 }}>
              TIP:
            </span>
            {slide.tips}
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginTop: 8,
              borderTop: '1px solid #222',
              paddingTop: 14,
            }}
          >
            <button
              type="button"
              className="zato-btn"
              onClick={() => {
                onLoadSample();
                onClose();
              }}
            >
              载入示例分支作品 →
            </button>

            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="zato-btn"
                disabled={idx === 0}
                onClick={() => setIdx((i) => Math.max(0, i - 1))}
              >
                <ChevronLeft size={14} /> 上一步
              </button>
              {idx < SLIDES.length - 1 ? (
                <button
                  type="button"
                  className="zato-btn zato-btn-primary"
                  onClick={() => setIdx((i) => Math.min(SLIDES.length - 1, i + 1))}
                >
                  下一步 <ChevronRight size={14} />
                </button>
              ) : (
                <button
                  type="button"
                  className="zato-btn zato-btn-primary"
                  onClick={onClose}
                >
                  开始创作
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
