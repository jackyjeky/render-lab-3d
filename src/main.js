import * as THREE from 'three';
import {buildHeroNpcActor, buildVexa, buildWarden} from './characters.js';
import {updateCamera} from './camera.js';
import {drawCaption} from './captions.js';
import {createPost} from './post.js';
import {fnv1a} from './textures.js';
import {SKY_PRESETS, buildWorld, makeSky} from './world.js';

const WIDTH = 1080;
const HEIGHT = 1920;
const FPS = 30;
const ACTOR_BUILDERS = {
  vexa: buildVexa,
  warden: buildWarden,
  kael: (scene, seed) => buildHeroNpcActor(scene, seed, 'kael'),
  baker: (scene, seed) => buildHeroNpcActor(scene, seed, 'baker'),
  merchant: (scene, seed) => buildHeroNpcActor(scene, seed, 'merchant'),
  villager: (scene, seed) => buildHeroNpcActor(scene, seed, 'villager'),
  npc: (scene, seed) => buildHeroNpcActor(scene, seed, 'villager'),
};

const color = (value) => new THREE.Color(value);

function makeEnvironment(renderer) {
  const generator = new THREE.PMREMGenerator(renderer);
  const environments = {};
  for (const preset of Object.keys(SKY_PRESETS)) {
    const envScene = new THREE.Scene();
    envScene.add(makeSky(10, preset));
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(9, 24),
      new THREE.MeshBasicMaterial({color: preset === 'night' ? '#1A1012' : preset === 'sunset' ? '#4A2A30' : '#8A7468'}),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -1.5;
    envScene.add(ground);
    environments[preset] = generator.fromScene(envScene, 0.02).texture;
    envScene.traverse((object) => {
      object.geometry?.dispose();
      if (object.material) object.material.dispose();
    });
  }
  generator.dispose();
  return environments;
}

function setupLighting(scene) {
  const key = new THREE.DirectionalLight('#FFC57A', 3.3);
  key.position.set(-2.6, 6.5, 6);
  key.target.position.set(0, 1, -3);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, {left: -7, right: 7, top: 10, bottom: -7, near: 0.5, far: 30});
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.025;
  key.shadow.radius = 4;

  const fill = new THREE.DirectionalLight('#6A7CFF', 1.5);
  fill.position.set(6, 3, 2);
  const back = new THREE.DirectionalLight('#FF8A4A', 2.2);
  back.position.set(-2.5, 4.5, -7);
  const back2 = new THREE.DirectionalLight('#B06CFF', 1.6);
  back2.position.set(5, 3, -5);
  const hemisphere = new THREE.HemisphereLight('#9A86D8', '#5A3028', 0.55);
  scene.add(key, key.target, fill, back, back2, hemisphere);
  return {key, fill, back, back2, hemisphere};
}

function createEngine(episode) {
  const renderer = new THREE.WebGLRenderer({antialias: false, powerPreference: 'high-performance'});
  renderer.setSize(WIDTH, HEIGHT, false);
  renderer.setPixelRatio(1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2('#C9787A', 0.016);
  scene.environment = makeEnvironment(renderer).sunset;
  scene.environmentIntensity = 0.85;
  const camera = new THREE.PerspectiveCamera(46, WIDTH / HEIGHT, 0.1, 200);
  const lighting = setupLighting(scene);
  const updateWorld = buildWorld(scene, episode.seed);
  const sky = scene.children.find((object) => object.userData.skyUniforms);
  const updateActors = Object.fromEntries(
    Object.entries(ACTOR_BUILDERS).map(([who, build]) => [
      who,
      build(scene, fnv1a(`${episode.seed}:${who}`)),
    ]),
  );
  const post = createPost(renderer, scene, camera);
  const output = document.getElementById('out');
  const context = output.getContext('2d', {alpha: false});

  const presetLighting = (preset) => {
    const values = {
      day: {
        key: ['#FFF0DC', 3], fill: ['#9DBBFF', 1], back: ['#FFE2B8', 1.6],
        back2: ['#B5C9FF', 0.7], hemi: ['#CFE0FF', '#8A6A55', 0.9], environment: 1,
      },
      sunset: {
        key: ['#FFC57A', 3.3], fill: ['#6A7CFF', 1.5], back: ['#FF8A4A', 2.2],
        back2: ['#B06CFF', 1.6], hemi: ['#9A86D8', '#5A3028', 0.55], environment: 0.85,
      },
      night: {
        key: ['#FF9A4A', 2], fill: ['#3D5CCC', 1.2], back: ['#7FA8FF', 2.4],
        back2: ['#4D58AB', 1], hemi: ['#31407A', '#3A1C12', 0.45], environment: 0.5,
      },
    }[preset];
    for (const [light, [tint, intensity]] of [
      [lighting.key, values.key],
      [lighting.fill, values.fill],
      [lighting.back, values.back],
      [lighting.back2, values.back2],
    ]) {
      light.color.copy(color(tint));
      light.intensity = intensity;
    }
    lighting.hemisphere.color.copy(color(values.hemi[0]));
    lighting.hemisphere.groundColor.copy(color(values.hemi[1]));
    lighting.hemisphere.intensity = values.hemi[2];
    renderer.toneMappingExposure = SKY_PRESETS[preset].exposure;
    scene.environmentIntensity = values.environment;
    scene.fog.color.copy(color(SKY_PRESETS[preset].fog));
    scene.fog.density = SKY_PRESETS[preset].density;
    sky.userData.skyUniforms.horizon.value.copy(color(SKY_PRESETS[preset].horizon));
    sky.userData.skyUniforms.topColor.value.copy(color(SKY_PRESETS[preset].top));
    sky.userData.skyUniforms.cloudColor.value.copy(color(preset === 'night' ? '#4B5B7F' : preset === 'day' ? '#D0CECC' : '#F0B496'));
  };

  const shotAt = (frame) => episode.shots.find((shot) => frame >= shot.from && frame < shot.to);
  const renderFrame = (frame, quality = 0.95) => {
    const shot = shotAt(Math.floor(frame));
    if (!shot) throw new Error(`Frame ${frame} is outside episode ${episode.id}`);
    context.clearRect(0, 0, WIDTH, HEIGHT);
    const hasMotionBlur = shot.type === 'whip' || shot.action === 'strike' || shot.action === 'slam';
    const samples = hasMotionBlur ? 4 : 1;
    if (samples > 1) {
      context.globalCompositeOperation = 'lighter';
      context.globalAlpha = 1 / samples;
    }
    for (let sample = 0; sample < samples; sample++) {
      const sampleFrame = frame + (samples > 1 ? sample / 8 : 0);
      const time = sampleFrame / FPS;
      const distance = updateCamera(camera, shot, sampleFrame, shot.actors);
      presetLighting(shot.preset);
      post.setPreset(shot.preset, distance);
      const hitFrame = sampleFrame - shot.from;
      post.setImpactFlash(shot.impactFlash === true && hitFrame >= 9 && hitFrame < 11);
      updateWorld(time, shot, sampleFrame);
      for (const [who, update] of Object.entries(updateActors)) {
        const actor = shot.actors.find((entry) => entry.who === who);
        update(time, actor ? {...actor, visible: true, event: shot.action, frame: sampleFrame - shot.from} : {visible: false});
      }
      post.composer.render();
      context.drawImage(renderer.domElement, 0, 0, WIDTH, HEIGHT);
    }
    context.globalCompositeOperation = 'source-over';
    context.globalAlpha = 1;
    drawCaption(context, episode.words, frame, episode.captionCase);
    return output.toDataURL('image/jpeg', quality);
  };

  return {renderFrame, renderer, scene, post, updateActors};
}

window.loadEpisode = async (episode) => {
  await document.fonts.load('800 128px Poppins');
  const words = episode.words?.length ? episode.words : episode.shots.flatMap((shot) => {
    const tokens = shot.vo.match(/\S+/g) ?? [];
    if (tokens.length === 0 || Math.floor((shot.to - shot.from) / tokens.length) < 5) {
      throw new Error(`Shot ${shot.id} cannot fit its subtitle words at five frames minimum`);
    }
    return tokens.map((token, index) => ({
      text: token.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}'’-]+$/gu, ''),
      start: shot.from + ((shot.to - shot.from) * index) / tokens.length,
      end: shot.from + ((shot.to - shot.from) * (index + 1)) / tokens.length,
      accent: /^(law|bell-ringer|voice|strike|seal|ringing)$/i.test(token.replace(/[^\p{L}\p{N}'’-]/gu, '')),
    }));
  });
  episode.words = words;
  window.engine?.renderer.dispose();
  window.engine = createEngine(episode);
  window.episode = episode;
  window.ready = true;
};

window.renderFrame = (frame, quality) => {
  if (!window.ready || !window.engine) throw new Error('Episode engine is not ready');
  return window.engine.renderFrame(frame, quality);
};
