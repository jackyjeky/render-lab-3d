import {useMemo} from 'react';
import {RoundedBox} from '@react-three/drei';
import * as THREE from 'three';

export const useSoftMaterial = (color: THREE.ColorRepresentation) =>
  useMemo(
    () => new THREE.MeshStandardMaterial({color, roughness: 0.78, metalness: 0.05}),
    [color],
  );

export const SoftBox = ({
  args,
  color,
  position,
  rotation,
}: {
  args: [number, number, number];
  color: THREE.ColorRepresentation;
  position?: [number, number, number];
  rotation?: [number, number, number];
}) => {
  const material = useSoftMaterial(color);
  const radius = Math.min(0.075, Math.min(...args) * 0.18);
  return (
    <group position={position} rotation={rotation}>
      <RoundedBox args={args} radius={radius} smoothness={3} bevelSegments={2} castShadow receiveShadow>
        <primitive object={material} attach="material" />
      </RoundedBox>
    </group>
  );
};

export const SoftMesh = ({
  geometry,
  color,
  position,
  scale,
  rotation,
}: {
  geometry: 'sphere' | 'cylinder' | 'torus';
  color: THREE.ColorRepresentation;
  position?: [number, number, number];
  scale?: [number, number, number];
  rotation?: [number, number, number];
}) => {
  const material = useSoftMaterial(color);
  return (
    <mesh position={position} scale={scale} rotation={rotation} castShadow receiveShadow>
      {geometry === 'sphere' && <sphereGeometry args={[0.5, 24, 18]} />}
      {geometry === 'cylinder' && <cylinderGeometry args={[0.5, 0.5, 1, 16]} />}
      {geometry === 'torus' && <torusGeometry args={[0.5, 0.12, 12, 24]} />}
      <primitive object={material} attach="material" />
    </mesh>
  );
};
