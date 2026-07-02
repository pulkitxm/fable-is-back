import React from 'react';
import {AbsoluteFill, interpolate, useCurrentFrame} from 'remotion';
import {CELL, LIT, PIG, SPRITES} from './pigData';
import {BIRD, BIRD_CELL, BIRD_SPRITES} from './birdData';

// ---------- palette ----------
const BG = '#161311';
const DOT = '#a8a49e';
const PIG_LIGHT = '#ce745f';
const PIG_DARK = '#b4634f';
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

// ---------- marquee glyphs (5x9, traced from the original) ----------
const GLYPHS: Record<string, string[]> = {
  F: ['11111', '11000', '10000', '10000', '11110', '11000', '10000', '10000', '10000'],
  A: ['01110', '11011', '11001', '11001', '11111', '11001', '11001', '11001', '11001'],
  B: ['11110', '11011', '10001', '10001', '11110', '11011', '10001', '11011', '11110'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '10000', '11000', '11111'],
  E: ['11111', '11000', '10000', '10000', '11110', '11000', '10000', '11000', '11111'],
  '5': ['11111', '11000', '10000', '10000', '11110', '00011', '00001', '11011', '01110'],
};

// dot-matrix 5x7 font (NOW SHOWING pill)
const DOTFONT: Record<string, string[]> = {
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  W: ['10001', '10001', '10001', '10101', '10101', '10101', '01010'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01110'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
};

const Glyph: React.FC<{ch: string; x: number; y: number; px: number; color: string}> = ({
  ch,
  x,
  y,
  px,
  color,
}) => (
  <>
    {(GLYPHS[ch] ?? []).map((row, ry) =>
      row.split('').map((c, rx) =>
        c === '1' ? (
          <rect
            key={`${rx}-${ry}`}
            x={x + rx * px}
            y={y + ry * px}
            width={px + 0.4}
            height={px + 0.4}
            fill={color}
          />
        ) : null
      )
    )}
  </>
);

const DotText: React.FC<{text: string; x: number; y: number; px: number; color: string}> = ({
  text,
  x,
  y,
  px,
  color,
}) => {
  const dots: React.ReactNode[] = [];
  let cx = 0;
  for (const ch of text) {
    const g = DOTFONT[ch] ?? DOTFONT[' '];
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

// ---------- marquee letters (timing measured from the original) ----------
const LETTERS: {ch: string; x: number; at: number}[] = [
  {ch: 'F', x: 312, at: 58},
  {ch: 'A', x: 376, at: 74},
  {ch: 'B', x: 442, at: 94},
  {ch: 'L', x: 506, at: 114},
  {ch: 'E', x: 570, at: 134},
];
const FIVE = {x: 670, at: 156, knockAt: 180, fixAt: 198};
const GLYPH_PX = 10;
const GLYPH_Y = 244;
const TILE_PAD = 8;
const TILE_Y = GLYPH_Y - 14;
const TILE_H = 9 * GLYPH_PX + 28;

const Tile: React.FC<{
  ch: string;
  x: number;
  scaleY: number;
  rotate?: number;
  dy?: number;
  bgOpacity?: number;
}> = ({ch, x, scaleY, rotate = 0, dy = 0, bgOpacity = 1}) => {
  const w = 5 * GLYPH_PX + TILE_PAD * 2;
  const cx = x - TILE_PAD + w / 2;
  const cy = TILE_Y + TILE_H / 2;
  return (
    <g
      transform={`translate(0 ${dy}) translate(${cx} ${cy}) rotate(${rotate}) scale(1 ${scaleY}) translate(${-cx} ${-cy})`}
    >
      <rect
        x={x - TILE_PAD}
        y={TILE_Y}
        width={w}
        height={TILE_H}
        rx={3}
        fill={TILE}
        opacity={bgOpacity}
      />
      <Glyph ch={ch} x={x} y={GLYPH_Y} px={GLYPH_PX} color={PINK} />
    </g>
  );
};

export const Scene: React.FC = () => {
  const f = useCurrentFrame();
  const lit = LIT[Math.min(f, LIT.length - 1)] ?? 0;

  // pig straight from the per-frame extracted data
  const pigFrame = PIG[Math.min(f, PIG.length - 1)];

  // the "5": flips in straight, gets knocked crooked, then straightened
  const fiveScale = interpolate(f, [FIVE.at, FIVE.at + 4], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const knock = interpolate(f, [FIVE.knockAt, FIVE.knockAt + 6], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const fix = interpolate(f, [FIVE.fixAt, FIVE.fixAt + 6], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const fiveRot = 10 * knock * (1 - fix);
  const fiveDy = 12 * knock * (1 - fix);

  return (
    <AbsoluteFill style={{backgroundColor: BG}}>
      <svg width={1080} height={1080}>
        {/* halftone scenery */}
        <Dots dots={rayDots} color={DOT} opacity={0.7} />
        <Dots dots={ladderShadow} color={DOT} />
        <Dots dots={ladderFront} color={DOT} />
        <Dots dots={signDots} color={lit > 0.5 ? CREAM : DOT} opacity={lit > 0.5 ? 0.9 : 0.55} />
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
          fill={lit > 0.5 ? '#1c1a17' : BG}
        />
        <DotText
          text="NOW SHOWING"
          x={PILL.x + 40}
          y={PILL.y + 26}
          px={5.4}
          color={lit > 0.5 ? AMBER : '#d8d4cc'}
        />

        {/* marquee letters */}
        {LETTERS.map(({ch, x, at}) => {
          const s = interpolate(f, [at, at + 4], [0, 1], {
            extrapolateLeft: 'clamp',
            extrapolateRight: 'clamp',
          });
          if (s <= 0) return null;
          return <Tile key={ch} ch={ch} x={x} scaleY={s} bgOpacity={1 - lit} />;
        })}
        {fiveScale > 0 && (
          <Tile
            ch="5"
            x={FIVE.x}
            scaleY={fiveScale}
            rotate={fiveRot}
            dy={fiveDy}
            bgOpacity={1 - lit}
          />
        )}

        {/* bird — flies in from the right, perches on the sign corner, flies off */}
        {BIRD[f] && (
          <g transform={`translate(${BIRD[f][1] * BIRD_CELL} ${BIRD[f][2] * BIRD_CELL})`}>
            {BIRD_SPRITES[BIRD[f][0]].map((row, ry) =>
              row.split('').map((c, rx) => {
                if (c === '.') return null;
                const o = c === '1' ? 0.3 : c === '2' ? 0.6 : 0.95;
                return (
                  <rect
                    key={`${rx}-${ry}`}
                    x={rx * BIRD_CELL}
                    y={ry * BIRD_CELL}
                    width={BIRD_CELL + 0.3}
                    height={BIRD_CELL + 0.3}
                    fill={DOT}
                    opacity={o}
                  />
                );
              })
            )}
          </g>
        )}

        {/* pig — exact per-frame sprites extracted from the source video */}
        {pigFrame && (
          <g transform={`translate(${pigFrame[1] * CELL} ${pigFrame[2] * CELL})`}>
            {SPRITES[pigFrame[0]].map((row, ry) =>
              row.split('').map((c, rx) => {
                if (c === '.') return null;
                const fill = c === 'K' ? '#1a1512' : c === 'd' ? PIG_DARK : PIG_LIGHT;
                return (
                  <rect
                    key={`${rx}-${ry}`}
                    x={rx * CELL}
                    y={ry * CELL}
                    width={CELL + 0.4}
                    height={CELL + 0.4}
                    fill={fill}
                  />
                );
              })
            )}
          </g>
        )}
      </svg>
    </AbsoluteFill>
  );
};
