import {ThreeCanvas} from '@remotion/three';
import {staticFile, useCurrentFrame} from 'remotion';
import * as THREE from 'three';
import {SkyDome} from './3d/SkyDome';
import {BellTowerSquare} from './3d/BellTowerSquare';
import {CameraRig} from './3d/CameraRig';
import {KaelRig} from './3d/KaelRig';
import {SkyBridge} from './3d/SkyBridge';
import {TownNpcRig} from './3d/TownNpcRig';
import {VexaRig} from './3d/VexaRig';
import {Vfx} from './3d/Vfx';
import {WardenRig} from './3d/WardenRig';
import {Subtitles} from './Subtitles';
import type {CastMember, Episode, WordEvent} from './episode';

const Character = ({member, frame}: {member: CastMember; frame: number}) => {
  if (member.character === 'vexa') return <VexaRig expression={member.expression} frame={frame} />;
  if (member.character === 'kael') return <KaelRig expression={member.expression} frame={frame} />;
  if (member.character === 'bell_ringer') return <WardenRig expression={member.expression} frame={frame} />;
  if (!member.role) return null;
  return <TownNpcRig role={member.role} expression={member.expression} frame={frame} />;
};

const ShotFrame = ({shot, frame}: {shot: Episode['shots'][number]; frame: number}) => {
  return (
    <ThreeCanvas
      width={1080}
      height={1920}
      gl={{
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.1,
        outputColorSpace: THREE.SRGBColorSpace,
      }}
      shadows
      camera={{position: [0, 0, 9.4], fov: 42, near: 0.1, far: 150}}
    >
      <color attach="background" args={['#edb9a9']} />
      <fog attach="fog" args={['#d6b2b8', 15, 38]} />
      <ambientLight intensity={0.28} color="#b8c5e2" />
      <hemisphereLight args={['#ffe1c2', '#665c78', 1.15]} />
      <directionalLight
        position={[-7, 4.5, 6]}
        intensity={2.25}
        color="#ffe0b6"
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-left={-12}
        shadow-camera-right={12}
        shadow-camera-top={14}
        shadow-camera-bottom={-14}
        shadow-bias={-0.00008}
        shadow-normalBias={0.025}
        shadow-radius={5}
      />
      <directionalLight position={[5, 3, -6]} intensity={1.4} color="#b4d7ff" />
      <directionalLight position={[0, 4, -7]} intensity={2.1} color="#ffd19a" />
      <pointLight position={[1, 2, 2]} intensity={shot.location === 'bell_tower_square' ? 0.62 : 0.45} color="#ffd1a1" />
      {shot.cast.some((member) => member.character === 'bell_ringer') && (
        <pointLight position={[0, 2.8, -2]} intensity={2.2} color="#a9ddff" distance={9} decay={2} />
      )}
      <SkyDome />
      <CameraRig move={shot.camera} angle={shot.camera_angle} focus={shot.camera_focus} frame={frame} />
      {shot.location === 'sky_bridge' ? <SkyBridge frame={frame} /> : <BellTowerSquare frame={frame} />}
        {shot.cast.map((member, index) => (
          <group
            key={`${member.character}-${index}`}
            position={getCastPosition(member, index, shot.camera_angle)}
          >
            <Character member={member} frame={frame} />
          </group>
        ))}
      <Vfx shot={shot} frame={frame} />
    </ThreeCanvas>
  );
};

const getCastPosition = (
  member: CastMember,
  index: number,
  angle: Episode['shots'][number]['camera_angle'],
): [number, number, number] => {
  if (member.position) return member.position;
  if (angle === 'over_shoulder') {
    return member.character === 'vexa' ? [-0.78, 0, 1.25] : [0.92, 0, -0.55];
  }
  if (member.character === 'bell_ringer') return [index === 0 ? 0 : 0.9, 0, -0.72];
  if (member.character === 'vexa' && index > 0) return [-0.92, 0, 0.55];
  if (member.character === 'vexa') return [0, 0, 0.15];
  if (member.character === 'kael') return [0.18, 0, 0.25];
  return [(index - (index > 0 ? 0.5 : 0)) * 1.2, 0, 0.3];
};

export const EpisodeVideo = ({
  episode,
  words,
}: {
  episode: Episode;
  words: WordEvent[];
}) => {
  const frame = useCurrentFrame();
  let startFrame = 0;
  const activeShot = episode.shots.find((shot) => {
    const isActive = frame < startFrame + shot.duration_frames;
    startFrame += shot.duration_frames;
    return isActive;
  }) ?? episode.shots[episode.shots.length - 1];
  const shotStart = episode.shots
    .slice(0, episode.shots.indexOf(activeShot))
    .reduce((start, shot) => start + shot.duration_frames, 0);
  const captionWords = words.length > 0 ? words : buildPreviewWords(episode);

  return (
    <div style={{width: 1080, height: 1920, backgroundColor: '#a7d5e6'}}>
      <style>{`@font-face{font-family:"Nunito Black";src:url("${staticFile('fonts/Nunito-Black.woff2')}") format("woff2");font-style:normal;font-weight:900;font-display:block}`}</style>
      <ShotFrame key={activeShot.id} shot={activeShot} frame={frame - shotStart} />
      <Subtitles words={captionWords} />
    </div>
  );
};

const buildPreviewWords = (episode: Episode): WordEvent[] => {
  let startFrame = 0;
  return episode.shots.flatMap((shot) => {
    const shotStart = startFrame / episode.format.fps;
    const shotDuration = shot.duration_frames / episode.format.fps;
    startFrame += shot.duration_frames;
    const tokens = shot.vo.match(/\S+/g) ?? [];
    const usableDuration = Math.max(0.5, shotDuration - shot.pause_after_ms / 1000);
    const step = usableDuration / Math.max(tokens.length, 1);
    return tokens.map((word, index) => ({
      word: word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}'’-]+$/gu, ''),
      start: shotStart + 0.08 + index * step,
      end: index === tokens.length - 1
        ? shotStart + shotDuration
        : shotStart + 0.08 + Math.min(usableDuration, (index + 0.8) * step),
    })).filter((event) => event.word.length > 0);
  });
};
