import React from 'react';
import {AbsoluteFill, interpolate, useCurrentFrame} from 'remotion';

// ---------- palette ----------
const BG = '#161311';
const DOT = '#a8a49e';
const PIG = '#c8705a';
const PIG_D = '#a85847';
const PINK = '#e0526a';
const TILE = '#222120';
const CREAM = '#fdf5da';
const AMBER = '#e8a33d';

// deterministic pseudo-random per grid cell
const rnd = (x: number, y: number) => {
  let n = x * 374761393 + y * 668265263;
  n = (n ^ (n >> 13)) * 1274126177;
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
};

// ---------- 5x7 pixel font ----------
const FONT: Record<string, string[]> = {
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  '5': ['11111', '10000', '10000', '11110', '00001', '10001', '01110'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  W: ['10001', '10001', '10001', '10101', '10101', '10101', '01010'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01110'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
};

// pixel-block text (for marquee letters)
const PixelText: React.FC<{
  text: string;
  x: number;
  y: number;
  px: number;
  color: string;
  gap?: number;
}> = ({text, x, y, px, color, gap = 1}) => {
  const rects: React.ReactNode[] = [];
  let cx = 0;
  for (const ch of text) {
    const g = FONT[ch] ?? FONT[' '];
    g.forEach((row, ry) =>
      row.split('').forEach((c, rx) => {
        if (c === '1')
          rects.push(
            <rect
              key={`${cx}-${rx}-${ry}`}
              x={x + (cx + rx) * px}
              y={y + ry * px}
              width={px + 0.5}
              height={px + 0.5}
              fill={color}
            />
          );
      })
    );
    cx += 5 + gap;
  }
  return <>{rects}</>;
};

// dot-matrix text (for NOW SHOWING)
const DotText: React.FC<{
  text: string;
  x: number;
  y: number;
  px: number;
  color: string;
}> = ({text, x, y, px, color}) => {
  const dots: React.ReactNode[] = [];
  let cx = 0;
  for (const ch of text) {
    const g = FONT[ch] ?? FONT[' '];
    g.forEach((row, ry) =>
      row.split('').forEach((c, rx) => {
        if (c === '1')
          dots.push(
            <circle
              key={`${cx}-${rx}-${ry}`}
              cx={x + (cx + rx) * px}
              cy={y + ry * px}
              r={px * 0.36}
              fill={color}
            />
          );
      })
    );
    cx += 6;
  }
  return <>{dots}</>;
};

// ---------- halftone helpers ----------
// signed distance to rounded rect border
const sdRoundRect = (
  px: number,
  py: number,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) => {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const qx = Math.abs(px - cx) - (w / 2 - r);
  const qy = Math.abs(py - cy) - (h / 2 - r);
  const ox = Math.max(qx, 0);
  const oy = Math.max(qy, 0);
  return Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - r;
};

type Dot = {x: number; y: number; o: number; r: number};

const roundRectDots = (
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  band: number,
  spacing: number,
  seed: number
): Dot[] => {
  const dots: Dot[] = [];
  for (let gy = y - band - 8; gy < y + h + band + 8; gy += spacing) {
    for (let gx = x - band - 8; gx < x + w + band + 8; gx += spacing) {
      const d = Math.abs(sdRoundRect(gx, gy, x, y, w, h, r));
      if (d > band) continue;
      const density = 1 - d / band;
      const rn = rnd(Math.round(gx) + seed, Math.round(gy));
      if (rn > density * 1.25) continue;
      dots.push({x: gx, y: gy, o: 0.25 + 0.75 * density, r: 1.8});
    }
  }
  return dots;
};

const lineDots = (
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  spacing: number,
  width: number,
  opacity: number,
  seed: number
): Dot[] => {
  const dots: Dot[] = [];
  const len = Math.hypot(x2 - x1, y2 - y1);
  const nx = -(y2 - y1) / len;
  const ny = (x2 - x1) / len;
  const rows = Math.max(1, Math.round(width / spacing));
  for (let i = 0; i <= len / spacing; i++) {
    const t = (i * spacing) / len;
    const bx = x1 + (x2 - x1) * t;
    const by = y1 + (y2 - y1) * t;
    for (let rIdx = 0; rIdx < rows; rIdx++) {
      const off = (rIdx - (rows - 1) / 2) * spacing;
      const rn = rnd(Math.round(bx * 3) + seed + rIdx * 97, Math.round(by * 3));
      if (rn > 0.85) continue;
      dots.push({
        x: bx + nx * off + (rn - 0.5) * 2,
        y: by + ny * off + (rn - 0.5) * 2,
        o: opacity * (0.5 + 0.5 * rn),
        r: 1.7,
      });
    }
  }
  return dots;
};

const Dots: React.FC<{dots: Dot[]; color: string; opacity?: number}> = ({
  dots,
  color,
  opacity = 1,
}) => (
  <>
    {dots.map((d, i) => (
      <circle key={i} cx={d.x} cy={d.y} r={d.r} fill={color} opacity={d.o * opacity} />
    ))}
  </>
);

// ---------- geometry ----------
const SIGN = {x: 250, y: 165, w: 545, h: 235, r: 42};
const PILL = {x: 322, y: 100, w: 392, h: 92, r: 34};
const LADDER = {
  topL: [428, 505],
  topR: [592, 505],
  botL: [305, 985],
  botR: [512, 985],
};

// precompute static dots (module scope — deterministic)
const signDots = roundRectDots(SIGN.x, SIGN.y, SIGN.w, SIGN.h, SIGN.r, 42, 7, 1);
const pillDots = roundRectDots(PILL.x, PILL.y, PILL.w, PILL.h, PILL.r, 26, 6, 2);

const ladderDots = (dx: number, skew: number, op: number, seed: number): Dot[] => {
  const [tlx, tly] = LADDER.topL;
  const [trx, try_] = LADDER.topR;
  const [blx, bly] = LADDER.botL;
  const [brx, bry] = LADDER.botR;
  const d: Dot[] = [];
  d.push(...lineDots(tlx + dx, tly, blx + dx + skew, bly, 6, 12, op, seed));
  d.push(...lineDots(trx + dx, try_, brx + dx + skew, bry, 6, 12, op, seed + 7));
  d.push(...lineDots(tlx + dx, tly, trx + dx, try_, 6, 10, op, seed + 13));
  for (const t of [0.18, 0.42, 0.66, 0.88]) {
    const lx = tlx + (blx - tlx) * t + dx + skew * t;
    const rx = trx + (brx - trx) * t + dx + skew * t;
    const yy = tly + (bly - tly) * t;
    d.push(...lineDots(lx, yy, rx, yy, 6, 10, op * 0.9, seed + 17 + t * 100));
  }
  return d;
};
const ladderFront = ladderDots(0, 0, 0.75, 3);
const ladderShadow = ladderDots(90, 190, 0.3, 4);

const rayDots: Dot[] = (() => {
  const d: Dot[] = [];
  for (const [y0, y1] of [
    [198, 252],
    [332, 388],
  ]) {
    for (let y = y0; y <= y1; y += 8) {
      d.push(...lineDots(845, y, 1085, y, 8, 1, 0.45, y));
    }
  }
  return d;
})();

// ---------- pig sprites ----------
// o = body, d = dark shade, K = black
const SIDE = [
  '...oo.........',
  '..ooooooooo...',
  '.ooooooooooo..',
  'oooooooooooo..',
  'oKoooooooooddd',
  'oooooooooooddd',
  '.oooooooooddd.',
  '..ooooooooddd.',
  '..oo..oo..dd..',
  '..oo..oo..dd..',
];
const SIDE2 = [
  '...oo.........',
  '..ooooooooo...',
  '.ooooooooooo..',
  'oooooooooooo..',
  'oKoooooooooddd',
  'oooooooooooddd',
  '.oooooooooddd.',
  '..ooooooooddd.',
  '.oo...oo...dd.',
  '.oo...oo...dd.',
];
const CLIMB = [
  '..oo....oo..',
  '.oooooooooo.',
  '.oooooooooo.',
  'oooooooooooo',
  'oooooooooood',
  '.ooooooooodd',
  '.ooooooooodd',
  'oo..o..o..oo',
  'oo........oo',
];
const FRONT = [
  '.oo......oo.',
  '.oooooooooo.',
  'oooooooooooo',
  'oKooooooooKo',
  'oooooooooooo',
  'oooddddddooo',
  '.oodododooo.',
  '.oooooooooo.',
  '.oo..oo..oo.',
  '.oo..oo..oo.',
];

const Sprite: React.FC<{grid: string[]; px: number}> = ({grid, px}) => (
  <>
    {grid.map((row, y) =>
      row.split('').map((c, x) => {
        if (c === '.') return null;
        const fill = c === 'K' ? '#111' : c === 'd' ? PIG_D : PIG;
        return (
          <rect
            key={`${x}-${y}`}
            x={x * px}
            y={y * px}
            width={px + 0.5}
            height={px + 0.5}
            fill={fill}
          />
        );
      })
    )}
  </>
);

// ---------- timeline ----------
const LETTERS: {ch: string; slot: number; at: number}[] = [
  {ch: 'F', slot: 0, at: 64},
  {ch: 'A', slot: 1, at: 72},
  {ch: 'B', slot: 2, at: 100},
  {ch: 'L', slot: 3, at: 118},
  {ch: 'E', slot: 4, at: 136},
];
const FIVE_AT = 172; // tilted tile appears
const FIVE_FIX = 196; // straightens
const LIGHT = 224; // sign lights up

const TILE_Y = 232;
const TILE_W = 62;
const TILE_H = 106;
const TILE_X0 = 306;
const tileX = (slot: number) => TILE_X0 + slot * 66;

const Tile: React.FC<{
  ch: string;
  x: number;
  scaleY: number;
  rotate?: number;
  w?: number;
  bgOpacity?: number;
}> = ({ch, x, scaleY, rotate = 0, w = TILE_W, bgOpacity = 1}) => (
  <g
    transform={`translate(${x + w / 2} ${TILE_Y + TILE_H / 2}) rotate(${rotate}) scale(1 ${scaleY}) translate(${-(x + w / 2)} ${-(TILE_Y + TILE_H / 2)})`}
  >
    <rect x={x} y={TILE_Y} width={w} height={TILE_H} rx={3} fill={TILE} opacity={bgOpacity} />
    <PixelText text={ch} x={x + (w - 50) / 2} y={TILE_Y + 15} px={10} color={PINK} />
  </g>
);

export const Scene: React.FC = () => {
  const f = useCurrentFrame();

  // ----- pig state machine -----
  const PX = 17;
  let pig: React.ReactNode = null;
  const pigWrap = (
    x: number,
    y: number, // feet baseline
    grid: string[],
    opts: {flipX?: boolean; rotate?: number; w?: number} = {}
  ) => {
    const w = (opts.w ?? grid[0].length) * PX;
    const h = grid.length * PX;
    return (
      <g
        transform={`translate(${x - w / 2} ${y - h}) ${
          opts.flipX ? `translate(${w} 0) scale(-1 1)` : ''
        } ${opts.rotate ? `rotate(${opts.rotate} ${w / 2} ${h})` : ''}`}
      >
        <Sprite grid={grid} px={PX} />
      </g>
    );
  };

  const walkGrid = Math.floor(f / 4) % 2 === 0 ? SIDE : SIDE2;
  // rear-up rotation before each letter push
  let rear = 0;
  for (const t0 of [...LETTERS.map((l) => l.at), FIVE_AT, FIVE_FIX]) {
    rear += interpolate(f, [t0 - 9, t0 - 3, t0 + 3], [0, -26, 0], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    });
  }

  if (f < 40) {
    // walk in from left, facing right
    const x = interpolate(f, [6, 40], [-140, 470], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    });
    if (f >= 4) pig = pigWrap(x, 988, walkGrid, {flipX: true});
  } else if (f < 58) {
    // climb ladder (back view)
    const y = interpolate(f, [40, 58], [988, 540]);
    const x = interpolate(f, [40, 58], [420, 505]);
    const bounce = Math.floor(f / 3) % 2 === 0 ? 0 : 5;
    pig = pigWrap(x, y + bounce, walkGrid, {flipX: true, rotate: 40});
  } else if (f < 210) {
    // on platform, facing left, rearing up to push letters
    pig = pigWrap(520, 540, SIDE, {rotate: rear});
  } else if (f < 216) {
    // turn to face camera
    pig = pigWrap(520, 540, FRONT);
  } else if (f < 242) {
    // tumble off to the right
    const t = interpolate(f, [216, 242], [0, 1]);
    const x = 520 + 260 * t;
    const y = 540 + 448 * (t * t);
    const rot = interpolate(f, [216, 242], [0, 360]);
    pig = pigWrap(x, y, FRONT, {rotate: rot});
  } else if (f < 254) {
    pig = pigWrap(780, 988, FRONT);
  } else if (f < 284) {
    // stand side, facing left (like original)
    pig = pigWrap(780, 988, SIDE);
  } else if (f < 312) {
    // walk off right
    const x = interpolate(f, [284, 310], [780, 1220], {
      extrapolateRight: 'clamp',
    });
    pig = pigWrap(x, 988, walkGrid, {flipX: true});
  }

  // ----- sign light-up -----
  const lit = interpolate(f, [LIGHT, LIGHT + 2, LIGHT + 4, LIGHT + 6, LIGHT + 9], [0, 1, 0.5, 1, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // five tile animation
  const fiveScale = interpolate(f, [FIVE_AT, FIVE_AT + 5], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const fiveRot = interpolate(f, [FIVE_FIX - 2, FIVE_FIX + 6], [-16, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill style={{backgroundColor: BG}}>
      <svg width={1080} height={1080}>
        {/* halftone scenery */}
        <Dots dots={rayDots} color={DOT} opacity={0.7} />
        <Dots dots={ladderShadow} color={DOT} />
        <Dots dots={ladderFront} color={DOT} />
        <Dots dots={signDots} color={lit > 0 ? CREAM : DOT} opacity={lit > 0 ? 0.9 : 0.55} />
        <Dots dots={pillDots} color={DOT} opacity={0.8} />

        {/* lit sign fill + glow */}
        {lit > 0 && (
          <>
            <rect
              x={SIGN.x + 8}
              y={SIGN.y + 8}
              width={SIGN.w - 16}
              height={SIGN.h - 16}
              rx={SIGN.r}
              fill={CREAM}
              opacity={lit}
              style={{filter: 'blur(24px)'}}
            />
            <rect
              x={SIGN.x + 8}
              y={SIGN.y + 8}
              width={SIGN.w - 16}
              height={SIGN.h - 16}
              rx={SIGN.r}
              fill={CREAM}
              opacity={lit}
            />
          </>
        )}

        {/* NOW SHOWING pill */}
        <rect
          x={PILL.x + 4}
          y={PILL.y + 4}
          width={PILL.w - 8}
          height={PILL.h - 8}
          rx={PILL.r}
          fill={lit > 0 ? '#1c1a17' : BG}
        />
        <DotText
          text="NOW SHOWING"
          x={PILL.x + 40}
          y={PILL.y + 26}
          px={5.4}
          color={lit > 0 ? AMBER : '#d8d4cc'}
        />

        {/* letter tiles */}
        {LETTERS.map(({ch, slot, at}) => {
          const s = interpolate(f, [at, at + 5], [0, 1], {
            extrapolateLeft: 'clamp',
            extrapolateRight: 'clamp',
          });
          if (s <= 0) return null;
          return <Tile key={ch + slot} ch={ch} x={tileX(slot)} scaleY={s} bgOpacity={1 - lit} />;
        })}
        {fiveScale > 0 && (
          <Tile ch="5" x={tileX(5) + 14} scaleY={fiveScale} rotate={fiveRot} w={66} bgOpacity={1 - lit} />
        )}

        {/* pig */}
        {pig}
      </svg>
    </AbsoluteFill>
  );
};
