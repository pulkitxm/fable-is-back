# fable is back

A [Remotion](https://remotion.dev) recreation of the Fable 5 announcement animation.

Original post: https://x.com/claudeai/status/2072402636813607381

A pixel pig walks in, climbs a ladder, headbutts split-flap tiles spelling
**FABLE 5** onto a halftone marquee (knocking the 5 crooked and fixing it),
a bird stops by to watch, the sign lights up, and the pig tumbles off.

The pig and bird sprites plus all their motion (`src/pigData.ts`,
`src/birdData.ts`) were extracted frame-by-frame from the source video, so
poses, timing, and trajectories match the original exactly. The dotted
billboard, ladder, and marquee are drawn procedurally in `src/Scene.tsx`.

## Usage

```sh
npm install
npx remotion studio   # preview
npm run render        # renders out.mp4
```
