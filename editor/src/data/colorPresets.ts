/* palette v2 */
export interface ColorPreset {
  id: string;
  name: string;
  /** Color stops from shadow (0) -> midtone -> highlight (255). Null means original colors. */
  stops: [number, number, number][] | null;
}

/**
 * 18 color-grading LUT presets matching Z.A.T.O. Game Scene Generator's palette aesthetic.
 */
export const COLOR_PRESETS: ColorPreset[] = [
  { id: 'original', name: '原图', stops: null },
  {
    id: 'purple-blue',
    name: '紫蓝',
    stops: [
      [8, 8, 16],
      [42, 46, 98],
      [112, 118, 205],
      [238, 240, 252],
    ],
  },
  {
    id: 'blue-white',
    name: '蓝白',
    stops: [
      [5, 8, 14],
      [22, 66, 112],
      [64, 152, 198],
      [242, 250, 255],
    ],
  },
  {
    id: 'deep-purple',
    name: '深紫',
    stops: [
      [10, 6, 16],
      [54, 34, 88],
      [126, 96, 174],
      [232, 224, 245],
    ],
  },
  {
    id: 'lavender',
    name: '淡紫',
    stops: [
      [16, 12, 20],
      [82, 62, 102],
      [168, 144, 188],
      [246, 240, 250],
    ],
  },
  {
    id: 'bronze-gold',
    name: '棕金',
    stops: [
      [10, 8, 6],
      [74, 58, 34],
      [174, 146, 86],
      [246, 236, 204],
    ],
  },
  {
    id: 'warm-brown',
    name: '暖褐',
    stops: [
      [12, 7, 5],
      [86, 48, 24],
      [176, 118, 66],
      [248, 224, 190],
    ],
  },
  {
    id: 'warm-gold',
    name: '暖金',
    stops: [
      [12, 6, 4],
      [112, 42, 20],
      [204, 124, 52],
      [252, 236, 182],
    ],
  },
  {
    id: 'yellow-green',
    name: '黄绿',
    stops: [
      [8, 10, 6],
      [62, 74, 36],
      [166, 182, 72],
      [242, 246, 198],
    ],
  },
  {
    id: 'cold-green',
    name: '冷绿',
    stops: [
      [6, 10, 9],
      [34, 58, 48],
      [98, 142, 120],
      [226, 240, 232],
    ],
  },
  {
    id: 'cyan-blue',
    name: '青蓝',
    stops: [
      [5, 11, 13],
      [24, 62, 72],
      [76, 142, 152],
      [224, 244, 246],
    ],
  },
  {
    id: 'pink-purple',
    name: '粉紫',
    stops: [
      [14, 6, 14],
      [88, 34, 72],
      [182, 92, 156],
      [250, 226, 244],
    ],
  },
  {
    id: 'rose-red',
    name: '玫红',
    stops: [
      [14, 5, 10],
      [98, 20, 48],
      [198, 64, 106],
      [252, 220, 232],
    ],
  },
  {
    id: 'red',
    name: '红色',
    stops: [
      [12, 4, 4],
      [114, 18, 18],
      [208, 52, 42],
      [252, 224, 214],
    ],
  },
  {
    id: 'orange-red',
    name: '橙红',
    stops: [
      [12, 6, 4],
      [116, 36, 16],
      [218, 102, 42],
      [254, 232, 198],
    ],
  },
  {
    id: 'ash-white',
    name: '灰白',
    stops: [
      [12, 12, 14],
      [72, 74, 78],
      [158, 160, 165],
      [242, 242, 244],
    ],
  },
  {
    id: 'bw',
    name: '黑白',
    stops: [
      [0, 0, 0],
      [64, 64, 64],
      [168, 168, 168],
      [255, 255, 255],
    ],
  },
  {
    id: 'white',
    name: '白色',
    stops: [
      [20, 20, 20],
      [104, 104, 104],
      [196, 196, 196],
      [255, 255, 255],
    ],
  },
];

export function getColorPreset(id: string): ColorPreset {
  return COLOR_PRESETS.find((p) => p.id === id) ?? COLOR_PRESETS[5]; // default warm bronze-gold or original
}
