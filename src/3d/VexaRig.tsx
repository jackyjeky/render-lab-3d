import {spring, staticFile} from 'remotion';
import {AnimeFace} from './AnimeFace';
import {SoftBox, SoftMesh, useSoftMaterial} from './toonMaterials';
import {OptionalGltf} from './OptionalGltf';
import type {Expression} from '../episode';

const ProceduralVexaRig = ({expression, frame}: {expression: Expression; frame: number}) => {
  const entrance = spring({frame, fps: 30, config: {damping: 16, stiffness: 110}});
  const stride = Math.sin(frame * 0.12);
  const bob = Math.sin(frame * 0.075) * 0.045;
  const cyan = useSoftMaterial('#35eff5', {
    roughness: 0.36,
    metalness: 0.16,
    emissive: '#079da8',
    emissiveIntensity: 0.38,
  });
  const brass = useSoftMaterial('#c38c37', {roughness: 0.4, metalness: 0.32});

  return (
    <group
      position={[0, -2.62 + bob - (1 - entrance) * 0.12, 0]}
      rotation={[0, Math.sin(frame * 0.04) * 0.08, -0.035 + Math.sin(frame * 0.065) * 0.025]}
      scale={0.98 + entrance * 0.02}
    >
      <SoftBox args={[0.94, 1.08, 0.55]} color="#3c3a46" position={[0, 1.57, 0]} surface="fabric" />
      <SoftBox args={[1.02, 0.15, 0.59]} color="#d59b3b" position={[0, 2.13, 0.02]} />
      <SoftBox args={[0.18, 0.74, 0.59]} color="#a8742e" position={[-0.42, 1.66, 0.02]} />
      <SoftBox args={[0.18, 0.74, 0.59]} color="#a8742e" position={[0.42, 1.66, 0.02]} />

      <SoftBox args={[0.24, 0.29, 0.24]} color="#e8b391" position={[0, 2.25, 0]} />
      <SoftMesh geometry="sphere" color="#f0c29b" position={[0, 2.65, 0]} scale={[0.82, 0.78, 0.68]} surface="skin" />
      <AnimeFace expression={expression} />

      <SoftBox args={[0.88, 0.52, 0.62]} color="#514c72" position={[0, 2.78, -0.34]} surface="fabric" />
      <SoftBox args={[0.9, 0.24, 0.72]} color="#5b567c" position={[0, 2.98, -0.01]} surface="fabric" />
      <SoftBox args={[0.17, 0.54, 0.72]} color="#6c668c" position={[-0.38, 2.71, -0.01]} surface="fabric" />
      <SoftBox args={[0.17, 0.54, 0.72]} color="#6c668c" position={[0.38, 2.71, -0.01]} surface="fabric" />
      <SoftBox args={[0.32, 0.19, 0.22]} color="#5b567c" position={[-0.2, 2.91, 0.39]} rotation={[0, 0, 0.22]} surface="fabric" />
      <SoftBox args={[0.32, 0.19, 0.22]} color="#5b567c" position={[0.16, 2.91, 0.39]} rotation={[0, 0, -0.2]} surface="fabric" />
      <SoftBox args={[0.2, 0.5, 0.24]} color="#514c72" position={[-0.48, 2.55, 0.13]} rotation={[0, 0, 0.08]} surface="fabric" />
      <SoftBox args={[0.2, 0.48, 0.24]} color="#514c72" position={[0.48, 2.56, 0.13]} rotation={[0, 0, -0.08]} surface="fabric" />

      {[-0.28, 0.28].map((x) => (
        <mesh key={x} position={[x, 3.02, 0.35]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.105, 0.035, 6, 12]} />
          <primitive object={brass} attach="material" />
        </mesh>
      ))}

      <SoftBox args={[0.35, 0.12, 0.12]} color="#26232e" position={[-0.35, 2.12, 0.31]} rotation={[0, 0, 0.62]} />
      <SoftBox args={[0.27, 0.12, 0.12]} color="#d0b788" position={[0.31, 2.1, 0.31]} rotation={[0, 0, -0.62]} />
      <SoftBox args={[0.5, 0.61, 0.38]} color="#976c38" position={[-0.65, 1.12, 0.03]} />
      <mesh position={[-0.65, 1.12, 0.24]}>
        <torusGeometry args={[0.17, 0.035, 6, 12]} />
        <primitive object={brass} attach="material" />
      </mesh>

      {[-1, 1].map((side) => (
        <group key={side}>
          <SoftBox
            args={[0.32, 0.58, 0.34]}
            color="#33313b"
            position={[side * 0.64, 1.88, 0]}
            rotation={[0, 0, side * (-0.24 + stride * 0.09)]}
          />
          <SoftBox
            args={[0.29, 0.5, 0.32]}
            color={side === 1 ? '#293744' : '#3c3a46'}
            position={[side * 0.71, 1.4, 0.02]}
            rotation={[0, 0, side * (0.24 - stride * 0.08)]}
          />
          <SoftBox
            args={[0.31, 0.3, 0.35]}
            color={side === 1 ? '#20d8e8' : '#f0c29b'}
            position={[side * 0.73, 1.02, 0.04]}
          />
          {side === 1 && (
            <mesh position={[0.73, 1.02, 0.23]}>
              <boxGeometry args={[0.09, 0.22, 0.025]} />
              <primitive object={cyan} attach="material" />
            </mesh>
          )}
        </group>
      ))}

      {[-1, 1].map((side) => (
        <group key={side}>
          <SoftBox
            args={[0.34, 0.74, 0.38]}
            color="#30303a"
            position={[side * 0.24, 0.76, 0]}
            rotation={[0, 0, side * stride * 0.16]}
          />
          <SoftBox args={[0.39, 0.22, 0.56]} color="#34323d" position={[side * 0.24, 0.22, 0.08]} />
          <SoftBox args={[0.42, 0.11, 0.62]} color="#514658" position={[side * 0.24, 0.13, 0.08]} />
        </group>
      ))}
      <mesh position={[0.22, 1.56, 0.295]}>
        <boxGeometry args={[0.06, 0.2, 0.025]} />
        <primitive object={cyan} attach="material" />
      </mesh>
    </group>
  );
};

export const VexaRig = ({expression, frame}: {expression: Expression; frame: number}) => (
  <OptionalGltf
    src={staticFile('assets/vexa.glb')}
    enabled={false}
    targetHeight={3.6}
    animationName={expression === 'shock' ? 'React' : expression === 'determined' ? 'Walk' : 'Idle'}
    fallback={<ProceduralVexaRig expression={expression} frame={frame} />}
  />
);
