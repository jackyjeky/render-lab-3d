import {OutlinedBox, ToonMesh} from './toonMaterials';
import type {Expression} from '../episode';

export const TownNpcRig = ({
  role,
  expression,
  frame,
}: {
  role: 'baker' | 'blacksmith' | 'elder';
  expression: Expression;
  frame: number;
}) => {
  const clothes = role === 'baker' ? '#d29268' : role === 'blacksmith' ? '#56515a' : '#788d68';
  const hair = role === 'baker' ? '#6f4938' : role === 'blacksmith' ? '#333139' : '#d6d0bd';
  const eyeHeight = expression === 'blink' ? 0.025 : expression === 'shock' ? 0.15 : 0.08;
  return (
    <group position={[0, -2.1 + Math.sin(frame * 0.08) * 0.02, 0]}>
      <OutlinedBox args={[0.72, 0.95, 0.34]} color={clothes} position={[0, 0.62, 0]} />
      <OutlinedBox args={[0.65, 0.65, 0.44]} color="#e8bd91" position={[0, 1.42, 0.04]} />
      <OutlinedBox args={[0.67, 0.18, 0.48]} color={hair} position={[0, 1.78, 0.04]} />
      {[-0.16, 0.16].map((x) => (
        <ToonMesh key={x} geometry="sphere" color="#382c2d" position={[x, 1.44, 0.26]} scale={[0.055, eyeHeight, 0.025]} />
      ))}
      {role === 'baker' && <OutlinedBox args={[0.48, 0.18, 0.45]} color="#f5f0e4" position={[0, 1.87, 0.04]} />}
      {role === 'blacksmith' && <OutlinedBox args={[0.24, 0.32, 0.15]} color="#a8a6a2" position={[0.48, 0.92, 0]} />}
      {role === 'elder' && <OutlinedBox args={[0.32, 0.2, 0.26]} color="#658354" position={[-0.55, 0.15, 0]} />}
    </group>
  );
};
