import {staticFile} from 'remotion';
import {AnimeFace} from './AnimeFace';
import {SoftBox, SoftMesh, useSoftMaterial} from './toonMaterials';
import {OptionalGltf} from './OptionalGltf';
import type {Expression} from '../episode';

const ProceduralKaelRig = ({expression, frame}: {expression: Expression; frame: number}) => {
  const broom = useSoftMaterial('#a67643', {surface: 'wood'});
  const brass = useSoftMaterial('#c99745', {roughness: 0.42, metalness: 0.28});
  const stride = Math.sin(frame * 0.09);
  const lean = Math.sin(frame * 0.055) * 0.04;

  return (
    <group position={[0, -2.62 + lean, 0]} rotation={[0, Math.sin(frame * 0.035) * 0.06, -0.085]}>
      <SoftBox args={[0.94, 1.12, 0.56]} color="#718c65" position={[0, 1.48, 0]} surface="fabric" />
      <SoftBox args={[0.35, 0.3, 0.28]} color="#a5ae73" position={[0.05, 2.16, 0]} />
      <SoftMesh geometry="sphere" color="#efc69e" position={[0, 2.57, 0.02]} scale={[0.78, 0.72, 0.66]} surface="skin" />
      <AnimeFace expression={expression} />
      <SoftBox args={[0.82, 0.19, 0.7]} color="#d5d1c3" position={[0, 2.9, 0]} />
      <SoftBox args={[0.72, 0.15, 0.62]} color="#d5d1c3" position={[0, 2.99, -0.02]} />

      {[-0.19, 0.19].map((x) => (
        <group key={x}>
          <SoftMesh geometry="sphere" color="#f2dfaa" position={[x, 2.57, 0.38]} scale={[0.16, 0.085, 0.03]} />
          <mesh position={[x, 2.57, 0.42]}>
            <torusGeometry args={[0.13, 0.028, 6, 12]} />
            <primitive object={brass} attach="material" />
          </mesh>
        </group>
      ))}
      <SoftBox args={[0.08, 0.05, 0.12]} color="#c99745" position={[0, 2.57, 0.4]} />
      <SoftBox args={[0.16, 0.08, 0.06]} color="#e9eee2" position={[0, 2.52, 0.4]} />

      {[-1, 1].map((side) => (
        <group key={side}>
          <SoftBox args={[0.34, 0.55, 0.38]} color="#718c65" position={[side * 0.64, 1.83, 0]} rotation={[0, 0, side * (-0.2 + stride * 0.05)]} />
          <SoftBox args={[0.32, 0.58, 0.34]} color="#718c65" position={[side * 0.72, 1.35, 0.02]} rotation={[0, 0, side * (0.22 - stride * 0.06)]} />
          <SoftBox args={[0.32, 0.28, 0.36]} color="#efc69e" position={[side * 0.72, 0.98, 0.04]} />
        </group>
      ))}
      <SoftBox args={[0.4, 0.2, 0.3]} color="#d2b879" position={[-0.24, 0.17, 0.05]} />
      <SoftBox args={[0.42, 0.2, 0.3]} color="#d2b879" position={[0.24, 0.17, 0.05]} />
      <SoftBox args={[0.48, 0.12, 0.6]} color="#73634e" position={[-0.24, 0.09, 0.09]} />
      <SoftBox args={[0.48, 0.12, 0.6]} color="#73634e" position={[0.24, 0.09, 0.09]} />

      <mesh position={[0.72, 1.05, 0.06]} rotation={[0, 0, -0.32 + Math.sin(frame * 0.06) * 0.08]}>
        <cylinderGeometry args={[0.04, 0.04, 2.1, 7]} />
        <primitive object={broom} attach="material" />
      </mesh>
      <SoftBox args={[0.38, 0.3, 0.34]} color="#d2b879" position={[0.96, 0.1, 0.02]} rotation={[0, 0, -0.32]} />
      <SoftBox args={[0.34, 0.16, 0.37]} color="#c2a55f" position={[0.96, 0.19, 0.04]} rotation={[0, 0, -0.32]} />
    </group>
  );
};

export const KaelRig = ({expression, frame}: {expression: Expression; frame: number}) => (
  <OptionalGltf
    src={staticFile('assets/kael.glb')}
    targetHeight={3.45}
    animationName={expression === 'shock' ? 'React' : expression === 'determined' ? 'Walk' : 'Idle'}
    fallback={<ProceduralKaelRig expression={expression} frame={frame} />}
  />
);
