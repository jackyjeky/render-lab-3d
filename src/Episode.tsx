import {ThreeCanvas} from '@remotion/three';
import {staticFile, useCurrentFrame} from 'remotion';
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
      camera={{position: [0, 0, 10], fov: 34, near: 0.1, far: 100}}
    >
      <ambientLight intensity={1.4} />
      <directionalLight position={[-4, 6, 7]} intensity={3.2} castShadow />
      <pointLight position={[1, 2, 2]} intensity={shot.location === 'bell_tower_square' ? 1.2 : 0.55} color="#fff0c4" />
      <CameraRig move={shot.camera} frame={frame}>
        {shot.location === 'sky_bridge' ? <SkyBridge frame={frame} /> : <BellTowerSquare frame={frame} />}
        {shot.cast.map((member, index) => (
          <group key={`${member.character}-${index}`} position={[(index - (shot.cast.length - 1) / 2) * 1.25, 0, 1]}>
            <Character member={member} frame={frame} />
          </group>
        ))}
        <Vfx shot={shot} frame={frame} />
      </CameraRig>
    </ThreeCanvas>
  );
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

  return (
    <div style={{width: 1080, height: 1920, backgroundColor: '#a7d5e6'}}>
      <style>{`@font-face{font-family:"Montserrat ExtraBold";src:url("${staticFile('fonts/Montserrat-ExtraBold.woff2')}") format("woff2");font-style:normal;font-weight:800;font-display:block}`}</style>
      <ShotFrame key={activeShot.id} shot={activeShot} frame={frame - shotStart} />
      <Subtitles words={words} />
    </div>
  );
};
