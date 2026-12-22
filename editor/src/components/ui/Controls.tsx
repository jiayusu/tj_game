import React from 'react';
import { RotateCcw } from 'lucide-react';

interface SwitchControlProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
}

export const SwitchControl: React.FC<SwitchControlProps> = ({
  checked,
  onChange,
  label,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    data-checked={checked ? 'true' : 'false'}
    className="zato-switch"
    onClick={() => onChange(!checked)}
  >
    <span className="zato-switch-track">
      <span className="zato-switch-thumb" />
    </span>
    {label !== undefined ? (
      <span style={{ fontSize: 12, color: checked ? '#f0f0f0' : '#777' }}>
        {label}
      </span>
    ) : (
      <span style={{ fontSize: 12, color: checked ? '#f0f0f0' : '#777' }}>
        {checked ? '开' : '关'}
      </span>
    )}
  </button>
);

interface RangeControlProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  defaultValue?: number;
  onChange: (val: number) => void;
}

export const RangeControl: React.FC<RangeControlProps> = ({
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  defaultValue,
  onChange,
}) => {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
        }}
      >
        <span style={{ fontSize: 12, color: '#a8a8a8' }}>{label}</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <input
            type="number"
            className="zato-input mono"
            value={value}
            min={min}
            max={max}
            step={step}
            onChange={(e) => {
              const n = Number(e.target.value);
              if (Number.isFinite(n)) {
                onChange(Math.max(min, Math.min(max, n)));
              }
            }}
            style={{
              width: 58,
              padding: '2px 6px',
              fontSize: 12,
              textAlign: 'right',
            }}
          />
          {unit && (
            <span className="mono" style={{ fontSize: 11, color: '#6c6c6c' }}>
              {unit}
            </span>
          )}
          {defaultValue !== undefined && (
            <button
              type="button"
              title={`重置为 ${defaultValue}`}
              onClick={() => onChange(defaultValue)}
              style={{
                padding: 3,
                color: value === defaultValue ? '#444' : '#8a8a8a',
              }}
            >
              <RotateCcw size={12} />
            </button>
          )}
        </div>
      </div>
      <input
        type="range"
        className="zato-range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
};
