import {OutlinedBox, ToonMesh, useToonMaterial} from './toonMaterials';
import type {Expression} from '../episode';

export const WardenRig = ({expression, frame}: {expression: Expression; frame: number}) => {
  const bronze = useToonMaterial('#a56d2e');
  return (
    <group position={[0, -2.05 + Math.sin(frame * 0.09) * 0.04, 0]}>
      <OutlinedBox args={[0.9, 1.6, 0.44]} color="#292831" position={[0, 0.5, 0]} />
      <OutlinedBox args={[0.76, 0.72, 0.62]} color="#312d2a" position={[0, 1.62, 0.02]} />
      <mesh position={[0, 2.15, 0.02]}>
        <cylinderGeometry args={[0.48, 0.34, 0.62, 10]} />
        <primitive object={bronze} attach="material" />
      </mesh>
      <mesh position={[0, 1.83, 0.02]}>
        <cylinderGeometry args={[0.34, 0.47, 0.16, 10]} />
        <primitive object={bronze} attach="material" />
      </mesh>
      <ToonMesh geometry="sphere" color={expression === 'shock' ? '#ee4b42' : '#55e2e4'} position={[0, 1.63, 0.345]} scale={[0.35, 0.06, 0.035]} />
      <OutlinedBox args={[0.12, 0.75, 0.34]} color="#4a4136" position={[-0.55, 0.25, -0.03]} rotation={[0, 0, -0.18]} />
      <OutlinedBox args={[0.12, 0.75, 0.34]} color="#4a4136" position={[0.55, 0.25, -0.03]} rotation={[0, 0, 0.18]} />
    </group>
  );
};
