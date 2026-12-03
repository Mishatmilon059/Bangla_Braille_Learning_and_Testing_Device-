import React from 'react';
import { Composition } from 'remotion';
import { BrailleWriter } from './Video';
import { BrailleTutor } from './TutorVideo';
import { TOTAL_FRAMES, FPS } from './timeline';
import { TOTAL_FRAMES as TUTOR_FRAMES } from './tutorTimeline';

export const Root: React.FC = () => (
  <>
    <Composition id="BrailleWriter" component={BrailleWriter} durationInFrames={TOTAL_FRAMES} fps={FPS} width={1920} height={1080} />
    <Composition id="BrailleTutor" component={BrailleTutor} durationInFrames={TUTOR_FRAMES} fps={FPS} width={1920} height={1080} />
  </>
);
