import {Composition} from 'remotion';
import {Scene} from './Scene';

export const Root = () => (
  <Composition
    id="Fable"
    component={Scene}
    durationInFrames={316}
    fps={24}
    width={1080}
    height={1080}
  />
);
