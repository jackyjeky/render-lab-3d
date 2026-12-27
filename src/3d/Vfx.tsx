import {spring} from 'remotion';
import {ToonMesh, useToonMaterial} from './toonMaterials';
import type {Shot} from '../episode';

const ImpactFlash = ({visible}: {visible: boolean}) =>
  visible ? (
    <mesh position={[0, 0, 4]} renderOrder={5}>
      <planeGeometry args={[12, 20]} />
      <meshBasicMaterial color="#fff5d6" transparent opacity={0.92} depthWrite={false} />
    </mesh>
  ) : null;

export const Vfx = ({shot, frame}: {shot: Shot; frame: number}) => {
  const cyan = useToonMaterial('#28e8ef');
  const glass = useToonMaterial('#9deaf0');
  const gold = useToonMaterial('#f7db9a');
  const popFrame = shot.id === 10 ? 60 : Math.floor(shot.duration_frames / 2);
  const ringProgress = spring({frame: Math.max(0, frame), fps: 30, config: {damping: 24, stiffness: 90}});
  const flashActive = shot.vfx.includes('impact_flash') && frame === popFrame;

  return (
    <group>
      {shot.vfx.includes('cyan_shockwave') && (
        <mesh position={[0, -0.35, 1.2]} rotation={[0.1, 0, 0]}>
          <torusGeometry args={[0.55 + ringProgress * 2.8, 0.045, 6, 40]} />
          <primitive object={cyan} attach="material" transparent opacity={Math.max(0, 1 - ringProgress)} />
        </mesh>
      )}
      {shot.vfx.includes('bell_ripple') && [0, 1, 2].map((index) => (
        <mesh key={index} position={[0, 1.15, -0.2]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.7 + ((frame * 0.025 + index * 0.34) % 1) * 1.5, 0.025, 5, 28]} />
          <primitive object={gold} attach="material" transparent opacity={0.55} />
        </mesh>
      ))}
      {shot.vfx.includes('glass_shards') && Array.from({length: 12}, (_, index) => {
        const angle = (index / 12) * Math.PI * 2;
        const distance = 0.8 + Math.sin(index * 9.1) * 0.3 + Math.min(frame, 70) * 0.012;
        return (
          <mesh
            key={index}
            position={[Math.cos(angle) * distance, 0.4 + Math.sin(index * 2.3) * 1.4 + (frame % 100) * 0.004, 0.8]}
            rotation={[frame * 0.025 + index, frame * 0.017, angle]}
          >
            <boxGeometry args={[0.055, 0.32, 0.06]} />
            <primitive object={glass} attach="material" transparent opacity={0.76} />
          </mesh>
        );
      })}
      {shot.vfx.includes('radial_speed_lines') && Array.from({length: 16}, (_, index) => {
        const angle = (index / 16) * Math.PI * 2;
        const offset = Math.sin(frame * 0.11 + index) * 0.06;
        return (
          <mesh key={index} position={[Math.cos(angle) * (3.4 + offset), Math.sin(angle) * (5.4 + offset), -0.1]} rotation={[0, 0, angle]}>
            <boxGeometry args={[0.035, 0.55, 0.02]} />
            <meshBasicMaterial color="#fff7df" transparent opacity={0.38} />
          </mesh>
        );
      })}
      {shot.vfx.includes('seal_glow') && (
        <ToonMesh geometry="torus" color="#e8b44e" position={[0.72, -0.9, 0.8]} scale={[0.48, 0.48, 0.12]} />
      )}
      <ImpactFlash visible={flashActive} />
    </group>
  );
};
