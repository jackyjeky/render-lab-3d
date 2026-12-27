import {interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import type {WordEvent} from './episode';

export const Subtitles = ({words}: {words: WordEvent[]}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const time = frame / fps;
  const event = words.find((word) => time >= word.start && time <= word.end);
  if (!event) return null;

  const wordFrame = Math.max(0, frame - Math.floor(event.start * fps));
  const pop = spring({
    frame: wordFrame,
    fps,
    durationInFrames: fps * 0.08,
    config: {damping: 13, stiffness: 240, mass: 0.42},
  });
  const scale = interpolate(pop, [0, 0.68, 1], [0.85, 1.08, 1], {extrapolateRight: 'clamp'});

  return (
    <div
      style={{
        position: 'absolute',
        left: 120,
        top: 1080,
        width: 660,
        height: 160,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 10,
        pointerEvents: 'none',
        color: '#FFFFFF',
        fontFamily: '"Montserrat ExtraBold", Montserrat, sans-serif',
        fontSize: 120,
        fontWeight: 800,
        lineHeight: 1,
        textAlign: 'center',
        whiteSpace: 'nowrap',
        WebkitTextStroke: '11px #000000',
        paintOrder: 'stroke fill',
        textShadow: '0 4px 4px rgba(0,0,0,0.35)',
        transform: `scale(${scale})`,
      }}
    >
      {event.word.toLocaleUpperCase('en-US')}
    </div>
  );
};
