import {interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import type {WordEvent} from './episode';

export const Subtitles = ({
  words,
  emphasisWords = [],
}: {
  words: WordEvent[];
  emphasisWords?: string[];
}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const time = frame / fps;
  const event = words.find((word) => time >= word.start && time <= word.end);
  if (!event) return null;
  const normalizedWord = event.word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}'’-]+$/gu, '').toLocaleLowerCase();
  const isEmphasis = emphasisWords
    .flatMap((keyword) => keyword.match(/\S+/g) ?? [])
    .some(
      (keyword) =>
        keyword.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}'’-]+$/gu, '').toLocaleLowerCase() === normalizedWord,
    );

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
        top: 1352,
        width: 840,
        height: 144,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 10,
        pointerEvents: 'none',
        color: '#FFFFFF',
        fontFamily: '"Nunito Black", Nunito, sans-serif',
        fontSize: 116,
        fontWeight: 900,
        lineHeight: 1,
        textAlign: 'center',
        whiteSpace: 'nowrap',
        WebkitTextStroke: '10px #000000',
        paintOrder: 'stroke fill',
        textShadow: '0 8px 20px rgba(15,12,18,0.72)',
        transform: `scale(${scale})`,
      }}
    >
      {isEmphasis ? event.word.toLocaleUpperCase() : event.word}
    </div>
  );
};
