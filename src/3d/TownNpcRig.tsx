import {staticFile} from 'remotion';
import {AnimeFace} from './AnimeFace';
import {SoftBox, SoftMesh} from './toonMaterials';
import {OptionalGltf} from './OptionalGltf';
import type {Expression} from '../episode';

const ProceduralTownNpcRig = ({
  role,
  expression,
  frame,
}: {
  role: 'baker' | 'blacksmith' | 'elder';
  expression: Expression;
  frame: number;
}) => {
  const clothes = role === 'baker' ? '#d29268' : role === 'blacksmith' ? '#68616b' : '#788d68';
  const hair = role === 'baker' ? '#6f4938' : role === 'blacksmith' ? '#49434e' : '#d6d0bd';
  const cap = role === 'baker' ? '#f5f0e4' : hair;
  const stride = Math.sin(frame * 0.11);
  return (
    <group
      position={[0, -2.62 + Math.sin(frame * 0.08) * 0.025, 0]}
      rotation={[0, Math.sin(frame * 0.05) * 0.045, -0.025 + Math.sin(frame * 0.08) * 0.025]}
    >
      <SoftBox args={[0.8, 1.02, 0.56]} color={clothes} position={[0, 1.5, 0]} surface="fabric" />
      <SoftBox args={[0.23, 0.24, 0.23]} color="#e0ad83" position={[0, 2.13, 0]} />
      <SoftMesh geometry="sphere" color="#e8bd91" position={[0, 2.52, 0]} scale={[0.7, 0.68, 0.62]} surface="skin" />
      <AnimeFace expression={expression} eyeColor="#6d8293" />
      <SoftBox args={[0.74, 0.2, 0.68]} color={cap} position={[0, 2.83, 0]} />
      {role === 'baker' && <SoftBox args={[0.42, 0.2, 0.4]} color="#fff8e9" position={[0, 2.94, 0.03]} />}
      {role === 'elder' && (
        <SoftBox args={[0.42, 0.12, 0.65]} color="#788d68" position={[0, 2.92, 0.02]} />
      )}
      {role === 'blacksmith' && (
        <SoftBox args={[0.8, 0.1, 0.7]} color="#a8a6a2" position={[0, 2.88, 0]} />
      )}

      {[-1, 1].map((side) => (
        <group key={side}>
          <SoftBox args={[0.31, 0.5, 0.38]} color={clothes} position={[side * 0.55, 1.82, 0]} rotation={[0, 0, side * (-0.2 + stride * 0.06)]} />
          <SoftBox args={[0.28, 0.54, 0.34]} color={clothes} position={[side * 0.61, 1.38, 0.03]} rotation={[0, 0, side * (0.2 - stride * 0.06)]} />
          <SoftBox args={[0.32, 0.29, 0.36]} color="#e8bd91" position={[side * 0.61, 1.02, 0.05]} />
          <SoftBox args={[0.32, 0.69, 0.38]} color="#5d5760" position={[side * 0.22, 0.66, 0]} rotation={[0, 0, side * stride * 0.12]} />
          <SoftBox args={[0.39, 0.2, 0.52]} color="#5d5760" position={[side * 0.22, 0.2, 0.08]} />
        </group>
      ))}

      {role === 'blacksmith' && (
        <group position={[0.78, 1.28, 0.06]} rotation={[0, 0, -0.5]}>
          <SoftBox args={[0.13, 0.58, 0.13]} color="#987446" position={[0, -0.08, 0]} />
          <SoftBox args={[0.38, 0.18, 0.2]} color="#b6ada0" position={[0, 0.19, 0]} />
        </group>
      )}
      {role === 'baker' && (
        <SoftBox args={[0.46, 0.3, 0.38]} color="#bc9b66" position={[0.72, 1.03, 0.12]} />
      )}
      {role === 'elder' && (
        <group position={[-0.72, 1.12, 0.1]}>
          <SoftMesh geometry="cylinder" color="#66977b" scale={[0.13, 0.4, 0.13]} />
          <SoftBox args={[0.18, 0.07, 0.18]} color="#d9c997" position={[0, 0.22, 0]} />
        </group>
      )}
    </group>
  );
};

export const TownNpcRig = ({
  role,
  expression,
  frame,
}: {
  role: 'baker' | 'blacksmith' | 'elder';
  expression: Expression;
  frame: number;
}) => (
  <OptionalGltf
    src={staticFile('assets/npc_town.glb')}
    targetHeight={3.2}
    animationName={expression === 'shock' ? 'React' : expression === 'determined' ? 'Walk' : 'Idle'}
    fallback={<ProceduralTownNpcRig role={role} expression={expression} frame={frame} />}
  />
);
