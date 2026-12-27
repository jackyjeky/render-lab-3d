import {spring} from 'remotion';
import type {CameraMove} from '../episode';

export const CameraRig = ({
  move,
  frame,
  children,
}: {
  move: CameraMove;
  frame: number;
  children: React.ReactNode;
}) => {
  const progress = spring({frame, fps: 30, config: {damping: 18, stiffness: 85}});
  const drift = Math.sin(frame * 0.13) * 0.012;
  let x = drift;
  let y = Math.cos(frame * 0.11) * 0.009;
  let zoom = 1;

  if (move === 'aerial_dive') {
    zoom = 1.8 - 0.8 * progress;
    y -= 1.2 * (1 - progress);
  } else if (move === 'push_in') {
    zoom = 1 + 0.22 * progress;
  } else if (move === 'whip_pan') {
    x += 2.5 * (1 - progress);
    y += Math.sin(frame * 0.05) * (1 - progress) * 0.35;
  } else if (move === 'orbit') {
    x += Math.sin(frame * 0.025) * 0.32;
  } else if (move === 'impact_shake' && frame < 7) {
    const decay = (7 - frame) / 7;
    x += Math.sin(frame * 8.2) * 0.22 * decay;
    y += Math.cos(frame * 7.4) * 0.18 * decay;
    zoom += Math.sin(frame * 4) * 0.04 * decay;
  }

  return (
    <group position={[x, y, 0]} scale={zoom}>
      {children}
    </group>
  );
};
