import {SoftBox, SoftMesh, useSoftMaterial} from './toonMaterials';
import type {Expression} from '../episode';

export const WardenRig = ({expression, frame}: {expression: Expression; frame: number}) => {
  const bronze = useSoftMaterial('#a56d2e');
  const cloak = expression === 'shock' ? '#40303a' : '#292831';
  const stride = Math.sin(frame * 0.1);

  return (
    <group
      position={[0, -2.62 + Math.sin(frame * 0.09) * 0.035, 0]}
      rotation={[0, Math.sin(frame * 0.045) * 0.08, -0.025 + Math.sin(frame * 0.07) * 0.025]}
    >
      <SoftBox args={[1.08, 1.55, 0.58]} color={cloak} position={[0, 1.27, -0.02]} />
      <SoftBox args={[0.34, 0.27, 0.3]} color="#4a4136" position={[0, 2.13, 0]} />
      <SoftBox args={[0.96, 0.98, 0.8]} color="#312d2a" position={[0, 2.67, -0.02]} />
      <mesh position={[0, 3.18, -0.03]}>
        <cylinderGeometry args={[0.58, 0.41, 0.75, 10]} />
        <primitive object={bronze} attach="material" />
      </mesh>
      <SoftMesh geometry="sphere" color="#a56d2e" position={[0, 3.48, -0.03]} scale={[0.58, 0.3, 0.58]} />
      <mesh position={[0, 2.82, 0.01]}>
        <cylinderGeometry args={[0.43, 0.6, 0.18, 10]} />
        <primitive object={bronze} attach="material" />
      </mesh>
      <SoftBox args={[0.69, 0.07, 0.1]} color="#28252a" position={[0, 2.66, 0.405]} />
      {[-0.19, 0.19].map((x) => (
        <group key={x}>
          <SoftMesh geometry="sphere" color={expression === 'shock' ? '#ee4b42' : '#55e2e4'} position={[x, 2.66, 0.47]} scale={[0.085, 0.045, 0.035]} />
          <SoftMesh geometry="sphere" color="#fff5d6" position={[x - 0.018, 2.68, 0.504]} scale={[0.018, 0.014, 0.01]} />
        </group>
      ))}
      <SoftBox args={[0.12, 0.22, 0.1]} color="#c28c3e" position={[0, 2.49, 0.42]} />
      <SoftBox args={[0.52, 0.08, 0.1]} color="#4b3026" position={[0, 2.39, 0.42]} />

      {[-1, 1].map((side) => (
        <group key={side}>
          <SoftBox args={[0.4, 0.74, 0.46]} color="#3c3431" position={[side * 0.71, 1.82, 0]} rotation={[0, 0, side * (-0.24 + stride * 0.08)]} />
          <SoftBox args={[0.36, 0.66, 0.4]} color="#292831" position={[side * 0.76, 1.24, 0.04]} rotation={[0, 0, side * (0.24 - stride * 0.06)]} />
          <SoftBox args={[0.4, 0.36, 0.43]} color="#342d30" position={[side * 0.77, 0.76, 0.06]} />
          <SoftBox args={[0.4, 0.78, 0.4]} color="#383238" position={[side * 0.29, 0.38, 0]} rotation={[0, 0, side * stride * 0.12]} />
          <SoftBox args={[0.49, 0.22, 0.62]} color="#28252a" position={[side * 0.29, 0.14, 0.07]} />
        </group>
      ))}
      <SoftBox args={[0.72, 0.13, 0.64]} color="#a8742e" position={[0, 0.48, 0.31]} />
    </group>
  );
};
