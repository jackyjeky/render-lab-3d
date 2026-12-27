import {OutlinedBox, ToonMesh, useToonMaterial} from './toonMaterials';
import type {Expression} from '../episode';

export const KaelRig = ({expression, frame}: {expression: Expression; frame: number}) => {
  const broom = useToonMaterial('#a67643');
  const glasses = useToonMaterial('#c99745');
  return (
    <group position={[0, -2.05 + Math.sin(frame * 0.06) * 0.025, 0]}>
      <OutlinedBox args={[0.7, 0.92, 0.36]} color="#718c65" position={[0, 0.55, 0]} rotation={[0, 0, -0.12]} />
      <OutlinedBox args={[0.55, 0.58, 0.42]} color="#efc69e" position={[0, 1.35, 0.04]} />
      <ToonMesh geometry="sphere" color="#f2dfaa" position={[-0.12, 1.4, 0.25]} scale={[0.18, 0.055, 0.03]} />
      <ToonMesh geometry="sphere" color="#f2dfaa" position={[0.13, 1.4, 0.25]} scale={[0.18, 0.055, 0.03]} />
      <mesh position={[-0.13, 1.4, 0.29]}>
        <torusGeometry args={[0.12, 0.025, 6, 12]} />
        <primitive object={glasses} attach="material" />
      </mesh>
      <mesh position={[0.13, 1.4, 0.29]}>
        <torusGeometry args={[0.12, 0.025, 6, 12]} />
        <primitive object={glasses} attach="material" />
      </mesh>
      <OutlinedBox args={[0.22, 0.04, 0.04]} color="#895048" position={[0, 1.19, 0.25]} />
      <mesh position={[0.55, 0.72, 0.04]} rotation={[0, 0, -0.38]}>
        <cylinderGeometry args={[0.035, 0.035, 2.2, 6]} />
        <primitive object={broom} attach="material" />
      </mesh>
      <OutlinedBox args={[0.35, 0.3, 0.26]} color="#d2b879" position={[0.57, -0.02, 0]} rotation={[0, 0, -0.38]} />
    </group>
  );
};
