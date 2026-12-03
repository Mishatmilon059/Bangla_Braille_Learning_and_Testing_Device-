import React from 'react';
import { Composition } from 'remotion';
import { BrailleWriter } from './Video';
import { TOTAL_FRAMES, FPS } from './timeline';

export const Root: React.FC = () => (
  <Composition id="BrailleWriter" component={BrailleWriter} durationInFrames={TOTAL_FRAMES} fps={FPS} width={1920} height={1080} />
);
