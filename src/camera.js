import * as THREE from 'three';

const easeSine = (value) => 0.5 - Math.cos(Math.PI * value) * 0.5;
const easeCubic = (value) => value < 0.5 ? 4 * value ** 3 : 1 - ((-2 * value + 2) ** 3) / 2;
const easeOutExpo = (value) => value >= 1 ? 1 : 1 - Math.pow(2, -10 * value);
const clamp01 = (value) => Math.max(0, Math.min(1, value));

export function updateCamera(camera, shot, frame, actors) {
  const duration = Math.max(1, shot.to - shot.from);
  const progress = clamp01((frame - shot.from) / duration);
  const targetActor = shot.focus
    ? actors.find((actor) => actor.who === shot.focus)
    : actors[0];
  const actorPosition = targetActor?.pos ?? [0, 0, -4];
  const actorScale = targetActor?.scale ?? (targetActor?.who === 'warden' ? 1.2 : 1);
  const eyeHeight = targetActor?.who === 'warden' ? 2.98 : targetActor?.who === 'vexa' ? 1.79 : 2.11;
  const actorHeight = (targetActor?.who === 'warden' ? 4.25 : targetActor?.who === 'vexa' ? 2.85 : 2.75) * actorScale;
  const eyeY = actorPosition[1] + eyeHeight * actorScale;
  const lookY = eyeY - actorHeight * (shot.type === 'close' && targetActor?.who !== 'warden' ? 0.09 : 0.16);
  const target = new THREE.Vector3(actorPosition[0], lookY, actorPosition[2]);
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
      from.set(target.x, target.y + 1.1, target.z + 13);
      to.set(target.x, target.y + 0.8, target.z + 10);
      easing = progress;
      break;
    case 'medium':
      camera.fov = 40;
      from.set(target.x + 0.9, target.y + 0.8, target.z + 6.5);
      to.set(target.x - 0.9, target.y + 0.65, target.z + 5.8);
      break;
    case 'ots':
      camera.fov = 36;
      {
        const shoulderActor = actors.find((actor) => actor.who === 'vexa') ?? actors[0];
        const shoulderScale = (shoulderActor.scale ?? 1);
        from.set(shoulderActor.pos[0] - 0.7, shoulderActor.pos[1] + 1.45 * shoulderScale, shoulderActor.pos[2] - 10.5);
        to.set(shoulderActor.pos[0] - 0.5, shoulderActor.pos[1] + 1.3 * shoulderScale, shoulderActor.pos[2] - 9.8);
      }
      target.set(target.x + 0.2, lookY, target.z - 1);
      break;
    case 'close':
    case 'punch':
      camera.fov = shot.type === 'punch' ? 28 - 6 * easeOutExpo(Math.min(progress * 3, 1)) : 28;
      {
        const clearance = targetActor?.who === 'warden' ? 10.5 : 4.9;
        const dolly = shot.type === 'punch' ? 0.55 * easeOutExpo(Math.min(progress * 3, 1)) : 0;
        from.set(target.x + 0.2, lookY + actorHeight * 0.055, target.z + clearance - dolly);
      }
      to.copy(from);
      easing = shot.type === 'punch' ? Math.min(progress * 3, 1) : easeCubic(progress);
      break;
    case 'whip': {
      camera.fov = 46;
      const whip = clamp01((frame - shot.from) / 7);
      const yaw = -0.55 + 1.1 * (0.5 - Math.cos(Math.PI * whip) * 0.5);
      from.set(target.x + Math.sin(yaw) * 9, target.y + actorHeight * 0.45, target.z + Math.cos(yaw) * 9);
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
  const impactFrame = shot.action === 'impact' ? 0 : 9;
  const impactDrift = drift - impactFrame;
  if (['impact', 'strike', 'slam'].includes(shot.action) && impactDrift >= 0 && impactDrift < 7) {
    const amplitude = shot.action === 'slam' ? 0.09 : 0.065;
    const shake = amplitude * Math.exp(-6 * impactDrift / 30) * Math.sin(90 * impactDrift / 30);
    camera.position.x += shake;
    camera.position.y -= shake * 0.6;
  }
  camera.lookAt(target);
  if (shot.dutchAngle) camera.rotateZ(THREE.MathUtils.degToRad(shot.dutchAngle));
  camera.updateProjectionMatrix();
  return target.distanceTo(camera.position);
}
