import * as THREE from 'three';

const easeSine = (value) => 0.5 - Math.cos(Math.PI * value) * 0.5;
const easeCubic = (value) => value < 0.5 ? 4 * value ** 3 : 1 - ((-2 * value + 2) ** 3) / 2;
const clamp01 = (value) => Math.max(0, Math.min(1, value));

export function updateCamera(camera, shot, frame, actors) {
  const duration = Math.max(1, shot.to - shot.from);
  const progress = clamp01((frame - shot.from) / duration);
  const targetActor = shot.focus
    ? actors.find((actor) => actor.who === shot.focus)
    : actors[0];
  const actorPosition = targetActor?.pos ?? [0, 0, -4];
  const target = new THREE.Vector3(actorPosition[0], actorPosition[1] + (shot.type === 'close' ? 1.85 : shot.type === 'punch' ? 2.45 : 1.15), actorPosition[2]);
  const from = new THREE.Vector3();
  const to = new THREE.Vector3();
  let easing = easeCubic(progress);

  switch (shot.type) {
    case 'aerial':
      camera.fov = 55;
      from.set(0, 19, 20);
      to.set(0, 11, 6);
      target.set(0, 1, -22);
      easing = easeSine(progress);
      break;
    case 'wide':
      camera.fov = 46;
      from.set(target.x, target.y + 2.8, target.z + 13);
      to.set(target.x, target.y + 2.4, target.z + 10);
      easing = progress;
      break;
    case 'medium':
      camera.fov = 40;
      from.set(target.x + 0.9, target.y + 1.7, target.z + 6.5);
      to.set(target.x - 0.9, target.y + 1.45, target.z + 5.8);
      break;
    case 'ots':
      camera.fov = 50;
      {
        const shoulderActor = actors.find((actor) => actor.who === 'vexa') ?? actors[0];
        from.set(shoulderActor.pos[0] - 0.7, shoulderActor.pos[1] + 2.35, shoulderActor.pos[2] - 4.7);
        to.set(shoulderActor.pos[0] - 0.5, shoulderActor.pos[1] + 2.15, shoulderActor.pos[2] - 4.2);
      }
      target.set(target.x + 0.2, actorPosition[1] + 2.4, target.z - 1);
      break;
    case 'close':
    case 'punch':
      camera.fov = shot.type === 'punch' ? 28 - 6 * easeSine(Math.min(progress * 3, 1)) : 34;
      from.set(target.x + 0.2, target.y + 0.25, target.z + (shot.type === 'punch' ? 4.7 - 0.55 * easeSine(Math.min(progress * 3, 1)) : 7.6));
      to.copy(from);
      easing = shot.type === 'punch' ? Math.min(progress * 3, 1) : easeCubic(progress);
      break;
    case 'whip': {
      camera.fov = 46;
      const whip = clamp01((frame - shot.from) / 7);
      const yaw = -0.55 + 1.1 * (0.5 - Math.cos(Math.PI * whip) * 0.5);
      from.set(target.x + Math.sin(yaw) * 9, target.y + 3, target.z + Math.cos(yaw) * 9);
      to.copy(from);
      easing = 1;
      break;
    }
    default:
      throw new Error(`Unsupported camera type: ${shot.type}`);
  }

  camera.position.lerpVectors(from, to, easing);
  const drift = (frame - shot.from);
  camera.position.x += Math.sin(drift * 0.035) * 0.045;
  camera.position.y += Math.sin(drift * 0.027 + 0.8) * 0.025;
  if (shot.type === 'punch' && drift < 10) {
    camera.position.z -= (1 - drift / 10) * 0.45;
  }
  if (shot.action === 'impact' && drift < 7) {
    const shake = 0.06 * Math.exp(-6 * drift / 30) * Math.sin(90 * drift / 30);
    camera.position.x += shake;
    camera.position.y -= shake * 0.6;
  }
  camera.lookAt(target);
  camera.updateProjectionMatrix();
  return target.distanceTo(camera.position);
}
