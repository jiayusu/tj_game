import React, { useState } from 'react';
import { COLOR_PRESETS, getColorPreset } from '../../data/colorPresets';
import { NEUTRAL_STYLE } from '../../data/sampleProject';
import { SceneVisualStyle, StoryNode } from '../../types/story';
import { RangeControl, SwitchControl } from '../ui/Controls';

interface StyleTabProps {
  node: StoryNode;
  onUpdateNode: (
    nodeId: string,
    updater: (n: StoryNode) => StoryNode,
    recordHistory?: boolean
  ) => void;
}

function buildPresetGradientCss(stops: [number, number, number][] | null): string {
  if (!stops) {
    return 'linear-gradient(90deg, #1b1b1b, #6f523a, #7d9654, #c9b58e, #f2ede4)';
  }
  const cssStops = stops.map(
    (rgb, idx) =>
      `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]}) ${Math.round((idx / (stops.length - 1)) * 100)}%`
  );
  return `linear-gradient(90deg, ${cssStops.join(', ')})`;
}

export const StyleTab: React.FC<StyleTabProps> = ({ node, onUpdateNode }) => {
  const [paletteExpanded, setPaletteExpanded] = useState(true);
  const style = node.sceneData.style;
  const activePreset = getColorPreset(style.colorPresetId);

  const updateStyle = (patch: Partial<SceneVisualStyle>) => {
    onUpdateNode(node.id, (cur) => ({
      ...cur,
      sceneData: {
        ...cur.sceneData,
        style: { ...cur.sceneData.style, ...patch },
      },
    }));
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* 背景样式 */}
      <div className="inspector-section">
        <div className="inspector-section-header">
          <span>背景样式</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 11, color: '#888' }}>{activePreset.name}</span>
            <button
              type="button"
              className="zato-btn"
              style={{ padding: '2px 7px', fontSize: 11 }}
              title="恢复为未经滤镜处理的原图"
              onClick={() => updateStyle(NEUTRAL_STYLE)}
            >
              原图
            </button>
          </span>
        </div>
        <div className="inspector-section-body">
          <div>
            <button
              type="button"
              onClick={() => setPaletteExpanded((v) => !v)}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '4px 0',
                fontSize: 12,
                color: '#bbb',
              }}
            >
              <span>色彩预设 ({COLOR_PRESETS.length})</span>
              <span className="mono">{paletteExpanded ? '−' : '+'}</span>
            </button>

            {paletteExpanded && (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                  marginTop: 6,
                  maxHeight: 260,
                  overflowY: 'auto',
                  paddingRight: 2,
                }}
              >
                {COLOR_PRESETS.map((preset) => {
                  const selected = preset.id === style.colorPresetId;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => updateStyle({ colorPresetId: preset.id })}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '5px 8px',
                        border: selected ? '1px solid #f0f0f0' : '1px solid #1e1e1e',
                        background: selected ? '#161616' : '#080808',
                      }}
                    >
                      <span
                        style={{
                          fontSize: 12,
                          color: selected ? '#ffffff' : '#8f8f8f',
                        }}
                      >
                        {preset.name}
                      </span>
                      <span
                        style={{
                          width: 94,
                          height: 9,
                          border: '1px solid #353535',
                          background: buildPresetGradientCss(preset.stops),
                        }}
                      />
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <RangeControl
            label="曝光"
            value={style.exposure}
            min={0}
            max={55}
            defaultValue={27}
            onChange={(v) => updateStyle({ exposure: v })}
          />
          <RangeControl
            label="对比度"
            value={style.contrast}
            min={0}
            max={100}
            defaultValue={50}
            onChange={(v) => updateStyle({ contrast: v })}
          />
          <RangeControl
            label="色阶压缩"
            value={style.levels}
            min={0}
            max={100}
            defaultValue={0}
            onChange={(v) => updateStyle({ levels: v })}
          />
          <RangeControl
            label="网点颗粒"
            value={style.halftone}
            min={0}
            max={100}
            defaultValue={0}
            onChange={(v) => updateStyle({ halftone: v })}
          />
          <RangeControl
            label="边缘压暗"
            value={style.vignette}
            min={0}
            max={100}
            defaultValue={0}
            onChange={(v) => updateStyle({ vignette: v })}
          />
          <RangeControl
            label="失焦"
            value={style.blur}
            min={0}
            max={8}
            step={0.5}
            unit="px"
            defaultValue={0}
            onChange={(v) => updateStyle({ blur: v })}
          />

          <div
            style={{
              borderTop: '1px solid #242424',
              paddingTop: 10,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <div style={{ fontSize: 12, color: '#bbb' }}>取景</div>
            <RangeControl
              label="缩放"
              value={style.cameraZoom}
              min={100}
              max={180}
              unit="%"
              defaultValue={100}
              onChange={(v) => updateStyle({ cameraZoom: v })}
            />
            <RangeControl
              label="水平位置"
              value={style.cameraX}
              min={0}
              max={100}
              unit="%"
              defaultValue={50}
              onChange={(v) => updateStyle({ cameraX: v })}
            />
            <RangeControl
              label="垂直位置"
              value={style.cameraY}
              min={0}
              max={100}
              unit="%"
              defaultValue={50}
              onChange={(v) => updateStyle({ cameraY: v })}
            />
          </div>
        </div>
      </div>


      {/* 底部菜单 */}
      <div className="inspector-section">
        <div className="inspector-section-header">
          <span>底部系统菜单栏</span>
          <SwitchControl
            checked={style.showFooterMenu}
            onChange={(v) => updateStyle({ showFooterMenu: v })}
          />
        </div>
      </div>
    </div>
  );
};
