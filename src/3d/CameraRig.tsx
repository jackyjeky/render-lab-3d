import {useThree} from '@react-three/fiber';
import {spring} from 'remotion';
import type {CameraAngle, CameraFocus, CameraMove} from '../episode';

const focusPoint: Record<CameraFocus, [number, number, number]> = {
  vexa: [0, -0.5, 0.35],
  vexa_closeup: [0, 0.04, 0.35],
  warden: [0.38, -0.05, -0.55],
  warden_closeup: [0.22, 0.44, -0.45],
  tower: [0, 1, -1.85],
  plaza: [0, -1.12, -0.8],
  bridge: [0, -0.82, -1.2],
  kael: [0.18, -0.62, 0.25],
};

export const CameraRig = ({
  move,
  angle,
  focus,
  frame,
}: {
  move: CameraMove;
  angle: CameraAngle;
  focus: CameraFocus;
  frame: number;
}) => {
  const camera = useThree((state) => state.camera);
  const progress = spring({frame, fps: 30, config: {damping: 20, stiffness: 72}});
  const driftX = Math.sin(frame * 0.035) * 0.055;
  const driftY = Math.sin(frame * 0.047) * 0.025;
  const isCloseup = focus === 'vexa_closeup' || focus === 'warden_closeup';
  let distance = isCloseup ? 6.25 : 9.4;
  let azimuth = 0.28;
  let elevation = 0.11;
  let roll = 0;

  if (angle === 'low_angle') {
    azimuth = 0.34;
    elevation = -0.2;
  } else if (angle === 'high_aerial') {
    azimuth = 0.42;
    elevation = 0.62;
    distance = 15;
  } else if (angle === 'over_shoulder') {
    azimuth = -0.42;
    elevation = 0.06;
  } else if (angle === 'dutch_tilt') {
    azimuth = 0.48;
    elevation = 0.12;
    roll = -0.11;
  } else if (angle === 'three_quarter') {
    azimuth = 0.5;
  }

  if (focus === 'tower') distance += 2.1;
  if (move === 'aerial_dive') {
    distance -= (isCloseup ? 0.55 : angle === 'high_aerial' ? 5.2 : 1.7) * progress;
    elevation += angle === 'high_aerial' ? -0.25 * progress : 0.1 * (1 - progress);
  } else if (move === 'push_in') {
    distance -= (isCloseup ? 0.35 : 1.1) * progress;
  } else if (move === 'whip_pan') {
    azimuth += (progress - 0.5) * 0.58;
    roll += (1 - progress) * 0.04;
  } else if (move === 'orbit') {
    azimuth += Math.sin(frame * 0.025) * 0.22;
  } else if (move === 'impact_shake' && frame < 7) {
    const decay = (7 - frame) / 7;
    azimuth += Math.sin(frame * 8.2) * 0.04 * decay;
    elevation += Math.cos(frame * 7.4) * 0.035 * decay;
    distance -= Math.sin(frame * 4) * 0.16 * decay;
  }

  const [focusX, focusY, targetZ] = focusPoint[focus];
  const targetX = focusX + driftX + (angle === 'over_shoulder' ? 0.38 : 0);
  const targetY = focusY + driftY;
  camera.position.set(
    targetX + Math.sin(azimuth) * Math.cos(elevation) * distance,
    targetY + Math.sin(elevation) * distance,
    targetZ + Math.cos(azimuth) * Math.cos(elevation) * distance,
  );
  camera.up.set(0, 1, 0);
  camera.lookAt(targetX, targetY, targetZ);
  camera.rotateZ(roll + Math.sin(frame * 0.031) * 0.006);
  camera.updateMatrixWorld();

  return null;
};
