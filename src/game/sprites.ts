// 16-bit SNES-style pixel-art sprite matrices baked onto offscreen canvases.
// Each character in a grid maps to a curated 16-bit palette color.

export type SpriteKey =
  | 'zombie_0'
  | 'zombie_1'
  | 'zombie_atk'
  | 'zombie_headless'
  | 'hound_0'
  | 'hound_1'
  | 'hound_atk'
  | 'cultist_0'
  | 'cultist_atk'
  | 'armored_0'
  | 'armored_1'
  | 'armored_atk'
  | 'gargoyle_0'
  | 'gargoyle_1'
  | 'boss_0'
  | 'boss_atk'
  | 'crate'
  | 'medkit'
  | 'survivor_0'
  | 'survivor_1'
  | 'orb_0'
  | 'orb_1'
  | 'gun_pistol'
  | 'gun_shotgun'
  | 'gun_smg'
  | 'gun_rifle'
  | 'boss_fly_0'
  | 'boss_fly_1'
  | 'boss_fly_2'
  | 'boss_fly_3';

export interface SpriteEntry {
  normal: HTMLCanvasElement;
  flash: HTMLCanvasElement;
  w: number;
  h: number;
}

const PAL: Record<string, string> = {
  '.': '',          // transparent
  'k': '#090811',   // dark outline
  'w': '#f4efe0',   // bone / highlight white
  'g': '#639b57',   // zombie green mid
  'G': '#8bc473',   // zombie green light
  'd': '#365836',   // zombie green shadow
  'r': '#c92a2a',   // crimson blood / robe
  'R': '#ff4d4d',   // bright crimson / eye glow
  'm': '#6b141b',   // dark dried blood
  's': '#475569',   // steel mid
  'S': '#94a3b8',   // steel highlight
  'D': '#1e293b',   // steel shadow
  'b': '#8b5a2b',   // wood / leather mid
  'B': '#c48a47',   // wood highlight
  'n': '#4a2e16',   // wood shadow
  'y': '#facc15',   // gold / weakpoint core
  'o': '#f97316',   // orange fire / eye
  'p': '#7e22ce',   // occult purple
  'P': '#c084fc',   // purple glow
  'c': '#38bdf8',   // cyan / survivor coat trim
  'C': '#bae6fd',   // light cyan
  'f': '#e2c4a0',   // human skin
  'a': '#34d399',   // acid green
  'A': '#a7f3d0',   // bright acid core
};

type GridSpriteKey = Exclude<
  SpriteKey,
  'boss_fly_0' | 'boss_fly_1' | 'boss_fly_2' | 'boss_fly_3'
>;

const SPRITE_GRIDS: Record<GridSpriteKey, string[]> = {
  zombie_0: [
    '......kkkkkk......',
    '.....kGGGGGGk.....',
    '....kGGgggggGk....',
    '....kggkggkggk....',
    '....kgRggggRgk....',
    '....kggddddggk....',
    '.....kdkkkkdk.....',
    '....kkddrrddkk....',
    '..kkssrrrrrrsskk..',
    '.kGGssddmmddssGGk.',
    '.kGksddddddddskGk.',
    '.kdk.kddddddk.kdk.',
    '.....kddmmddk.....',
    '.....kddkkddk.....',
    '....kddk..kddk....',
    '....kdk....kdk....',
    '...kssk....kssk...',
    '...kDDk....kDDk...',
    '..kDDDk....kDDDk..',
    '..kkkk......kkkk..',
  ],
  zombie_1: [
    '......kkkkkk......',
    '.....kGGGGGGk.....',
    '....kGGgggggGk....',
    '....kggkggkggk....',
    '....kgRggggRgk....',
    '....kggddddggk....',
    '.....kdkkkkdk.....',
    '...kkkddrrddkkk...',
    '..kGGssrrrrrssGGk.',
    '.kGG.ksddmmdsk.kGk',
    '.kdk.kdddddddk..kk',
    '.....kddmmdddk....',
    '.....kddkkddk.....',
    '.....kdk..kddk....',
    '....kssk...kdk....',
    '....kDDk..kssk....',
    '...kDDDk..kDDk....',
    '...kkkk....kDDk...',
    '...........kkkk...',
    '..................',
  ],
  zombie_atk: [
    '.....kkkkkkkk.....',
    '....kGGGGGGGGk....',
    '...kGGggggggGGk...',
    '...kggRggggRggk...',
    '...kggkkkkkkggk...',
    '...kdkRRRRRRkdk...',
    '..kkddmmrrddmmkk..',
    '.kGGssssssssssGGk.',
    'kGGk.kddmmddk.kGGk',
    'kdk..kddddddk..kdk',
    '.....kddmmddk.....',
    '....kddk..kddk....',
    '....kssk..kssk....',
    '...kDDk....kDDk...',
    '...kDDk....kDDk...',
    '...kkkk....kkkk...',
    '..................',
    '..................',
    '..................',
    '..................',
  ],
  zombie_headless: [
    '..................',
    '..................',
    '..................',
    '..................',
    '......kRRRRk......',
    '.....krmmmmrk.....',
    '....kkddrrddkk....',
    '..kkssrrrrrrsskk..',
    '.kGGssddmmddssGGk.',
    '.kGksddddddddskGk.',
    '.....kddmmddk.....',
    '.....kddkkddk.....',
    '....kddk..kddk....',
    '....kdk....kdk....',
    '...kssk....kssk...',
    '...kDDk....kDDk...',
    '..kDDDk....kDDDk..',
    '..kkkk......kkkk..',
    '..................',
    '..................',
  ],
  hound_0: [
    '..................kkkk....',
    '.................krrrrk...',
    '................krRyRrwk..',
    '.......kkkkkkkkkrrrrwwwk..',
    '.....kkmmrrrrrrmmrrkkkk...',
    '...kkmmwwmmrrwwmmrrk......',
    '..kmmrrrrrrrrrrrrrk.......',
    '.kmmkmmrrrmmmrrrmmk.......',
    '.kdk.kmmk...kmmkmmk.......',
    '.....kdk.....kdk.kdk......',
    '....kdk.......kdk.kdk.....',
    '....kk.........kk..kk.....',
  ],
  hound_1: [
    '..................kkkk....',
    '.................krrrrk...',
    '................krRyRrwk..',
    '.......kkkkkkkkkrrrrwwwk..',
    '.....kkmmrrrrrrmmrrkkkk...',
    '...kkmmwwmmrrwwmmrrk......',
    '..kmmrrrrrrrrrrrrrk.......',
    '..kmmkmmrrrmmmrrrk........',
    '...kdk.kmmk..kmmk.........',
    '......kdk.....kdk.........',
    '.....kdk.......kdk........',
    '.....kk.........kk........',
  ],
  hound_atk: [
    '.......kkkkkk.............',
    '......krrrrrrk............',
    '.....krRyyyyRrk...........',
    '....krrkwwwwkrrk..........',
    '....krrRkkkkRrrk..........',
    '...kkmmrrrrrrmmkk.........',
    '..kmmwwmmrrwwmmrrk........',
    '.kmmk..kmmmmk..kmmk.......',
    '.kdk....kmmk....kdk.......',
    '........kdk...............',
    '.......kdk................',
    '.......kk.................',
  ],
  cultist_0: [
    '......kkkkkk......',
    '.....krrrrrrk.....',
    '....krrRRRRrrk....',
    '....krkwwwwkrk....',
    '....krkRkkRkrk....',
    '....krkwwwwkrk....',
    '.....krmmmmrk.....',
    '...kkrrrrrrrrkk...',
    '..krrrmmmmmmmrrk..',
    '.krrkmrrrrrrmkrrk.',
    '.kfk.kmryyrmk.kAk.',
    '.....kmrrrrrmk.kak',
    '.....kmrrrrrmk.kbk',
    '....kmrrrrrrrmkkbk',
    '....kmrrrmmrrrmkbk',
    '...kmmrrrrrrrrmkbk',
    '...kmmmmmmmmmmmkbk',
    '...kkkkkkkkkkkkkbk',
  ],
  cultist_atk: [
    '......kkkkkk......',
    '.....krrrrrrk.....',
    '....krrRRRRrrk....',
    '....krkwwwwkrk....',
    '....krkYkkYkrk....',
    '....krkwwwwkrk....',
    '.....krmmmmrk.....',
    '..kkkrrrrrrrrkkk..',
    '.kAAkrmmmmmmmrkAAk',
    '.kaakmryyyyyrmkaak',
    '..kk.kmryyyrmk.kk.',
    '.....kmrrrrrmk....',
    '.....kmrrrrrmk....',
    '....kmrrrrrrrmk...',
    '....kmrrrmmrrrmk..',
    '...kmmrrrrrrrrmk..',
    '...kmmmmmmmmmmmk..',
    '...kkkkkkkkkkkkk..',
  ],
  armored_0: [
    '.......kkkkkk.......',
    '......kwwwwwwk......',
    '.....kwwkwwkwwk.....',
    '.....kwRwwwwRwk.....',
    '.....kwwkkkkwwk.....',
    '..kkkkSSSSSSSSkkkk..',
    '.kSSSSssssssssSSSSk.',
    '.kSSssDDssssDDssSSk.',
    '.kssDDDDssssDDDDssk.',
    'kSSssDDSSyySSDDssSSk',
    'kSSssDDSSssSSDDssSSk',
    'kDDssDDDDDDDDDDssDDk',
    '.kkssDDDDDDDDDDsskk.',
    '..kDDssssssssssDDk..',
    '..kDDkSSSSSSSSkDDk..',
    '..kDDk.kDDDDk.kDDk..',
    '..kkk..kDDDk..kDDk..',
    '.......kDDDk..kDDk..',
    '......kSSSSk..kSSSk.',
    '......kkkkkk..kkkkk.',
  ],
  armored_1: [
    '.......kkkkkk.......',
    '......kwwwwwwk......',
    '.....kwwkwwkwwk.....',
    '.....kwRwwwwRwk.....',
    '.....kwwkkkkwwk.....',
    '..kkkkSSSSSSSSkkkk..',
    '.kSSSSssssssssSSSSk.',
    '.kSSssDDssssDDssSSk.',
    '.kssDDDDssssDDDDssk.',
    'kSSssDDSSyySSDDssSSk',
    'kSSssDDSSssSSDDssSSk',
    'kDDssDDDDDDDDDDssDDk',
    '.kkssDDDDDDDDDDsskk.',
    '..kDDssssssssssDDk..',
    '..kDDkSSSSSSSSkDDk..',
    '..kDDk.kDDDDk.kDDk..',
    '..kkk..kDDDk..kkk...',
    '.......kSSSk........',
    '.......kkkkk........',
    '....................',
  ],
  armored_atk: [
    '.......kkkkkk.......',
    '......kwwwwwwk......',
    '.....kwRwwwwRwk.....',
    '.....kwwkkkkwwk.....',
    '..kkkkSSSSSSSSkkkk..',
    '.kSSSSssssssssSSSSk.',
    'kSSssRRRRRRRRRRssSSk',
    'kSSssDDSSyySSDDssSSk',
    'kDDssDDDDDDDDDDssDDk',
    '.kkssDDDDDDDDDDsskk.',
    '..kDDssssssssssDDk..',
    '..kDDkSSSSSSSSkDDk..',
    '..kDDk.kDDDDk.kDDk..',
    '..kkk..kDDDk..kDDk..',
    '.......kSSSk..kSSSk.',
    '.......kkkkk..kkkkk.',
    '....................',
    '....................',
    '....................',
    '....................',
  ],
  gargoyle_0: [
    '.kk............kk.',
    'kppk...kkkk...kppk',
    'kpPpk.kppppk.kpPpk',
    'kppPpkpRppRpkpPppk',
    '.kppPppppppppPppk.',
    '..kpppPppppPpppk..',
    '...kppppppppppk...',
    '....kkppwwppkk....',
    '.....kppppppk.....',
    '....kppk..kppk....',
    '...kppk....kppk...',
    '...kkk......kkk...',
  ],
  gargoyle_1: [
    '..................',
    '.......kkkk.......',
    '......kppppk......',
    '.....kpRppRpk.....',
    '...kkkppppppkkk...',
    '..kpppPppppPpppk..',
    '.kppppppwwppppppk.',
    'kppk..kppppk..kppk',
    'kk....kppkpp....kk',
    '.....kppk.kppk....',
    '.....kkk...kkk....',
    '..................',
  ],
  boss_0: [
    '.........kkkkkkkk.........',
    '........kwwwwwwwwk........',
    '.......kwwkwwwwkwwk.......',
    '.......kwRwwwwwwRwk.......',
    '.......kwwwkkkkwwwk.......',
    '....kkkkkwwmmmmwwkkkkk....',
    '..kkSSSSSSssssssSSSSSSkk..',
    '.kSSSSssDDDDDDDDDDssSSSSk.',
    '.kSSssDDsswwwwwwssDDssSSk.',
    'kSSssDDsswDDDDDDwssDDssSSk',
    'kSSssDDsswDyyyyDwssDDssSSk',
    'kDDssDDsswDyoooywssDDssDDk',
    'kDDssDDsswDyyyyDwssDDssDDk',
    'kSSssDDsswDDDDDDwssDDssSSk',
    '.kSSssDDsswwwwwwssDDssSSk.',
    '.kDDssDDDDDDDDDDDDDDssDDk.',
    '..kkssDDSSSSSSSSSSDDsskk..',
    '...kDDssDDkkDDkkDDssDDk...',
    '...kDDk.kDDk..kDDk.kDDk...',
    '..kSSk..kDDk..kDDk..kSSk..',
    '..kSk...kSSk..kSSk...kSk..',
    '..kk...kSSSSkkSSSSk...kk..',
    '.......kkkkkkkkkkkk.......',
  ],
  boss_atk: [
    '.........kkkkkkkk.........',
    '........kwwwwwwwwk........',
    '.......kwRwwwwwwRwk.......',
    '.......kwwkRRRRkwwk.......',
    '....kkkkkwwmmmmwwkkkkk....',
    '.kkkSSSSSSssssssSSSSSSkkk.',
    'kSSSSssDDDDDDDDDDssSSSSSSk',
    'kSSssDDsswRRRRRRwssDDssSSk',
    'kSSssDDsswRyyyyRwssDDssSSk',
    'kDDssDDsswRywwyRwssDDssDDk',
    'kDDssDDsswRyyyyRwssDDssDDk',
    'kSSssDDsswRRRRRRwssDDssSSk',
    '.kSSssDDsswwwwwwssDDssSSk.',
    '.kDDssDDDDDDDDDDDDDDssDDk.',
    '..kkssDDSSSSSSSSSSDDsskk..',
    '...kDDssDDkkDDkkDDssDDk...',
    '..kSSk..kDDk..kDDk..kSSk..',
    '.kSSk...kSSk..kSSk...kSSk.',
    '.kSk...kSSSSkkSSSSk...kSk.',
    '.kk....kkkkkkkkkkkk....kk.',
    '..........................',
    '..........................',
    '..........................',
  ],
  crate: [
    'kkkkkkkkkkkkkk',
    'kBBBBBBBBBBBBk',
    'kBbbbbbbbbbbBk',
    'kBbnbbbbbbnbBk',
    'kBbbnbbbbnbbBk',
    'kBbbbnbbnbbbBk',
    'kBbbbbnnbbbbBk',
    'kBbbbbnnbbbbBk',
    'kBbbbnbbnbbbBk',
    'kBbbnbbbbnbbBk',
    'kBbnbbbbbbnbBk',
    'kBbbbbbbbbbbBk',
    'kBnnnnnnnnnnBk',
    'kkkkkkkkkkkkkk',
  ],
  medkit: [
    '....kkkkkk....',
    '...kssssssk...',
    'kkkwwwwwwwwkkk',
    'kwwwwrrrrwwwwk',
    'kwwwwrrrrwwwwk',
    'kwwrrrrrrrrwwk',
    'kwwrrrrrrrrwwk',
    'kwwwwrrrrwwwwk',
    'kwwwwrrrrwwwwk',
    'kssssssssssssk',
    'kkkkkkkkkkkkkk',
  ],
  survivor_0: [
    '.....kkkkkk.....',
    '....kBBBBBBk....',
    '....kffffffk....',
    '....kfkffkfk....',
    '....kffffffk....',
    '.....kffffk.....',
    '..kkkCCCCCCkkk..',
    '.kffkCCCCCCkffk.',
    '.kfk.kCCCCk.kfk.',
    '.....kcccck.....',
    '.....kssssk.....',
    '....ksskkssk....',
    '....kssk.kssk...',
    '....kDDk.kDDk...',
    '....kkk...kkk...',
  ],
  survivor_1: [
    '.kk..kkkkkk..kk.',
    'kffkkBBBBBBkkffk',
    '.kffkffffffkffk.',
    '..kkkfkffkfkkkk.',
    '....kffffffk....',
    '.....kffffk.....',
    '....kCCCCCCk....',
    '....kCCCCCCk....',
    '.....kCCCCk.....',
    '.....kcccck.....',
    '.....kssssk.....',
    '....ksskkssk....',
    '....kssk.kssk...',
    '....kDDk.kDDk...',
    '....kkk...kkk...',
  ],
  orb_0: [
    '..kkkk..',
    '.kaAAak.',
    'kaAAAAak',
    'kAAwwAAk',
    'kAAwwAAk',
    'kaAAAAak',
    '.kaAAak.',
    '..kkkk..',
  ],
  orb_1: [
    '..kkkk..',
    '.kAAAAk.',
    'kAAwwAAk',
    'kAwyywAk',
    'kAwyywAk',
    'kAAwwAAk',
    '.kAAAAk.',
    '..kkkk..',
  ],
  gun_pistol: [
    '.........kkkk...............',
    '........kSSRSsk.............',
    '........kSSsssk.............',
    '........kSsDDsk.............',
    '........kssDDsk.............',
    '.......kssDDDDsk............',
    '.......kDDDDDDDk............',
    '......kssDDDDDssk...........',
    '......kDDsssssDDk...........',
    '.....kDDssDDDssDDk..........',
    '.....kDDsDDDDDsDDk..........',
    '....kDDkfffffffkDDk.........',
    '....kkkffBBfffBBfkk.........',
    '......kffffkkkffffk.........',
    '......kfffk...kfffk.........',
    '......kffk.....kffk.........',
    '......kkk.......kkk.........',
  ],
  gun_shotgun: [
    '........kkkkk...............',
    '.......kSSRSSk..............',
    '......kSSsSsSSk.............',
    '......kSSsDsSSk.............',
    '.....kSSssDssSSk............',
    '.....kssDDDDDssk............',
    '....kssDDDDDDDssk...........',
    '....kDDssDDDssDDk...........',
    '...kDDssDDDDDssDDk..........',
    '...kDDDDDDDDDDDDDk..........',
    '..kDDDDssDDDssDDDDk.........',
    '..kDDssDDDDDDDssDDk.........',
    '.kbbDDDDDDDDDDDDDbbk........',
    '.kbBbDDDDDDDDDDDbBbk........',
    'kbBBbDDDDDDDDDDDbBBbk.......',
    'kbbnbkfffffffffkbnbbk.......',
    'kbbnkffBBfffBBffknbbk.......',
    '.kk.kffffkkkffffk.kk........',
    '....kfffk...kfffk...........',
    '....kkkk.....kkkk...........',
  ],
  gun_smg: [
    '........kkkkk...............',
    '.......kSDRDSk..............',
    '.......kSDDDDk..............',
    '......kssDDDDsk.............',
    '......kDDsDDsDDk............',
    '.....kDDssDDssDDk...........',
    '....kDDsDDDDDDsDDk..........',
    '....kDDDDsDDsDDDDk..........',
    '...kDDssDDDDDDssDDk.........',
    '...kDDsDDDDDDDDsDDk.........',
    '..kDDkDDsDDDDsDDkDDk........',
    '..kkk.kssDDDDssk.kkk........',
    '......kDDssssDDk............',
    '.....kffkDDDDkffk...........',
    '.....kfBkDDDDkBfk...........',
    '.....kffkDDDDkffk...........',
    '......kk.kDDk.kk............',
    '.........kDDk...............',
    '.........kkkk...............',
  ],
  gun_rifle: [
    '........kkkkk...............',
    '.......kSgRgSk..............',
    '.......kSDDDSk..............',
    '......kSgDDDgSk.............',
    '.....kSSgDDDgSSk............',
    '.....kssDDDDDssk............',
    '....kssgDDDDDgssk...........',
    '....kDDsDDDDDsDDk...........',
    '...kDDggDDDDDggDDk..........',
    '...kDDDgDDDDDgDDDk..........',
    '..kDDggDDDDDDDggDDk.........',
    '..kDDgDDDDDDDDDgDDk.........',
    '.kDDggDDDDDDDDDggDDk........',
    '.kDDkfffffffffffkDDk........',
    '.kkk.kffBBfffBBfk.kk........',
    '.....kfffkDDkfffk...........',
    '.....kffk.kDk.kffk..........',
    '......kk..kDk..kk...........',
    '..........kkk...............',
  ],
};

let cachedAtlas: Record<SpriteKey, SpriteEntry> | null = null;

function bakeSprite(grid: string[], isFlash: boolean): HTMLCanvasElement {
  const h = grid.length;
  const w = grid[0].length;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  for (let y = 0; y < h; y++) {
    const row = grid[y];
    for (let x = 0; x < w; x++) {
      const ch = row[x];
      const color = PAL[ch];
      if (!color) continue;
      ctx.fillStyle = isFlash ? (ch === 'k' ? '#cbd5e1' : '#ffffff') : color;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return c;
}

function stripExteriorWhite(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;
  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const isBg = (idx: number) => {
    const o = idx * 4;
    if (data[o + 3] < 20) return true;
    return data[o] > 235 && data[o + 1] > 235 && data[o + 2] > 235;
  };

  const pushIfBg = (x: number, y: number) => {
    if (x < 0 || x >= w || y < 0 || y >= h) return;
    const idx = y * w + x;
    if (visited[idx] || !isBg(idx)) return;
    visited[idx] = 1;
    queue[tail++] = idx;
  };

  for (let x = 0; x < w; x++) {
    pushIfBg(x, 0);
    pushIfBg(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    pushIfBg(0, y);
    pushIfBg(w - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++];
    data[idx * 4 + 3] = 0;
    const x = idx % w;
    const y = (idx / w) | 0;
    pushIfBg(x - 1, y);
    pushIfBg(x + 1, y);
    pushIfBg(x, y - 1);
    pushIfBg(x, y + 1);
  }

  ctx.putImageData(imgData, 0, 0);
}

function buildFlapFrame(
  src: HTMLCanvasElement,
  flapAmount: number,
  bodyBob: number,
  wingTuck: number
): SpriteEntry {
  const sw = src.width;
  const sh = src.height;
  const padX = 4;
  const padY = 10;
  const outW = sw + padX * 2;
  const outH = sh + padY * 2;

  const normal = document.createElement('canvas');
  normal.width = outW;
  normal.height = outH;
  const nCtx = normal.getContext('2d')!;
  nCtx.imageSmoothingEnabled = false;

  const leftShoulder = Math.floor(sw * 0.36);
  const rightShoulder = Math.ceil(sw * 0.64);
  const maxWingSpan = Math.max(1, leftShoulder);

  for (let x = 0; x < sw; x++) {
    let dy = bodyBob;
    let dx = padX + x;

    if (x < leftShoulder) {
      const dist = (leftShoulder - x) / maxWingSpan;
      dy = Math.round(bodyBob + flapAmount * dist * 10);
      dx = Math.round(padX + x + dist * wingTuck);
    } else if (x > rightShoulder) {
      const dist = (x - rightShoulder) / maxWingSpan;
      dy = Math.round(bodyBob + flapAmount * dist * 10);
      dx = Math.round(padX + x - dist * wingTuck);
    }

    nCtx.drawImage(src, x, 0, 1, sh, dx, padY + dy, 1, sh);
  }

  // Bake white hit-flash silhouette
  const flash = document.createElement('canvas');
  flash.width = outW;
  flash.height = outH;
  const fCtx = flash.getContext('2d')!;
  fCtx.imageSmoothingEnabled = false;
  fCtx.drawImage(normal, 0, 0);
  fCtx.globalCompositeOperation = 'source-in';
  fCtx.fillStyle = '#ffffff';
  fCtx.fillRect(0, 0, outW, outH);

  return { normal, flash, w: outW, h: outH };
}

const BOSS_WINGED_DATA_URI =
  'data:image/png;base64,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';

function hydrateWingedBossAtlas(atlas: Record<SpriteKey, SpriteEntry>) {
  if (typeof Image === 'undefined') return;
  const img = new Image();
  const isFileProtocol =
    typeof window !== 'undefined' && window.location.protocol === 'file:';
  img.src = isFileProtocol ? BOSS_WINGED_DATA_URI : '/assets/aistudio/image_db91f6a5.png';
  img.onerror = () => {
    if (img.src !== BOSS_WINGED_DATA_URI) {
      img.src = BOSS_WINGED_DATA_URI;
    }
  };
  img.onload = () => {
    const bw = 78;
    const bh = 102;
    const base = document.createElement('canvas');
    base.width = bw;
    base.height = bh;
    const bCtx = base.getContext('2d')!;
    bCtx.imageSmoothingEnabled = false;
    bCtx.drawImage(img, 0, 0, bw, bh);
    stripExteriorWhite(bCtx, bw, bh);

    // 4 wing-flap flight frames: up, level, downstroke, recovery
    atlas.boss_fly_0 = buildFlapFrame(base, -0.95, 2, 1);
    atlas.boss_fly_1 = buildFlapFrame(base, 0.0, 0, 0);
    atlas.boss_fly_2 = buildFlapFrame(base, 1.05, -2, 5);
    atlas.boss_fly_3 = buildFlapFrame(base, 0.2, 0, 2);
  };
}

export function getSpriteAtlas(): Record<SpriteKey, SpriteEntry> {
  if (cachedAtlas) return cachedAtlas;
  const atlas = {} as Record<SpriteKey, SpriteEntry>;
  (Object.keys(SPRITE_GRIDS) as Array<keyof typeof SPRITE_GRIDS>).forEach((key) => {
    const grid = SPRITE_GRIDS[key];
    atlas[key] = {
      normal: bakeSprite(grid, false),
      flash: bakeSprite(grid, true),
      w: grid[0].length,
      h: grid.length,
    };
  });

  // Fallback until /assets/aistudio/image_db91f6a5.png decodes
  atlas.boss_fly_0 = atlas.boss_0;
  atlas.boss_fly_1 = atlas.boss_0;
  atlas.boss_fly_2 = atlas.boss_atk;
  atlas.boss_fly_3 = atlas.boss_0;

  hydrateWingedBossAtlas(atlas);

  cachedAtlas = atlas;
  return atlas;
}
