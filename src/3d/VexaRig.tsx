import {spring} from 'remotion';
import {OutlinedBox, ToonMesh, useToonMaterial} from './toonMaterials';
import type {Expression} from '../episode';

export const VexaRig = ({expression, frame}: {expression: Expression; frame: number}) => {
  const entrance = spring({frame, fps: 30, config: {damping: 14, stiffness: 120}});
  const bob = Math.sin(frame * 0.075) * 0.035;
  const cyan = useToonMaterial('#22e4ef');
  const brass = useToonMaterial('#c38c37');
  const eyeHeight = expression === 'shock' ? 0.18 : expression === 'blink' ? 0.035 : 0.11;
  return (
    <group position={[0, -2.1 + bob, 0]} scale={0.9 + entrance * 0.1}>
      <OutlinedBox args={[0.8, 1.15, 0.34]} color="#33313b" position={[0, 0.72, 0]} />
      <OutlinedBox args={[0.92, 0.18, 0.39]} color="#d59b3b" position={[0, 1.22, 0.02]} />
      <OutlinedBox args={[0.16, 0.96, 0.12]} color="#a8742e" position={[-0.39, 0.66, 0.04]} />
      <OutlinedBox args={[0.16, 0.96, 0.12]} color="#a8742e" position={[0.39, 0.66, 0.04]} />
      <OutlinedBox args={[0.82, 0.8, 0.48]} color="#f0c29b" position={[0, 1.8, 0.02]} />
      <OutlinedBox args={[0.86, 0.28, 0.52]} color="#5b567c" position={[0, 2.2, 0.02]} />
      <OutlinedBox args={[0.16, 0.58, 0.47]} color="#6c668c" position={[-0.38, 1.95, 0.04]} />
      <OutlinedBox args={[0.16, 0.58, 0.47]} color="#6c668c" position={[0.38, 1.95, 0.04]} />
      {[-0.2, 0.2].map((x) => (
        <group key={x}>
          <ToonMesh geometry="sphere" color="#fff8e9" position={[x, 1.83, 0.275]} scale={[0.13, eyeHeight, 0.035]} />
          <ToonMesh geometry="sphere" color="#c27c28" position={[x, 1.82, 0.31]} scale={[0.055, Math.min(eyeHeight * 0.72, 0.1), 0.025]} />
        </group>
      ))}
      <OutlinedBox args={[0.24, 0.045, 0.045]} color={expression === 'determined' ? '#554049' : '#7e3940'} position={[0, 1.57, 0.285]} />
      <OutlinedBox args={[0.35, 0.13, 0.12]} color="#272330" position={[-0.63, 0.92, 0.05]} rotation={[0, 0, -0.25]} />
      <OutlinedBox args={[0.2, 0.38, 0.22]} color="#20d8e8" position={[0.57, 0.67, 0.13]} />
      <mesh position={[0.57, 0.67, 0.25]}>
        <boxGeometry args={[0.07, 0.22, 0.03]} />
        <primitive object={cyan} attach="material" />
      </mesh>
      <OutlinedBox args={[0.3, 0.35, 0.28]} color="#976c38" position={[-0.58, 0.28, 0.02]} />
      <mesh position={[-0.58, 0.28, 0.19]}>
        <torusGeometry args={[0.11, 0.025, 6, 12]} />
        <primitive object={brass} attach="material" />
      </mesh>
      <OutlinedBox args={[0.25, 0.4, 0.28]} color="#30303a" position={[-0.22, -0.02, 0]} />
      <OutlinedBox args={[0.25, 0.4, 0.28]} color="#30303a" position={[0.22, -0.02, 0]} />
      <mesh position={[-0.2, 2.3, 0.18]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.09, 0.035, 6, 12]} />
        <primitive object={brass} attach="material" />
      </mesh>
      <mesh position={[0.2, 2.3, 0.18]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.09, 0.035, 6, 12]} />
        <primitive object={brass} attach="material" />
      </mesh>
    </group>
  );
};
