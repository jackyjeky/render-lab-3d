import {useMemo} from 'react';
import {Outlines} from '@react-three/drei';
import * as THREE from 'three';

const gradientMap = (() => {
  const data = new Uint8Array([
    70, 70, 70, 255,
    150, 150, 150, 255,
    255, 255, 255, 255,
  ]);
  const texture = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
})();

export const useToonMaterial = (color: THREE.ColorRepresentation) =>
  useMemo(() => new THREE.MeshToonMaterial({color, gradientMap}), [color]);

export const OutlinedBox = ({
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
  const toon = useToonMaterial(color);
  return (
    <group position={position} rotation={rotation}>
      <mesh castShadow receiveShadow>
        <boxGeometry args={args} />
        <primitive object={toon} attach="material" />
        <Outlines thickness={0.03} color="#111111" />
      </mesh>
    </group>
  );
};

export const ToonMesh = ({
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
  const material = useToonMaterial(color);
  return (
    <mesh position={position} scale={scale} rotation={rotation} castShadow receiveShadow>
      {geometry === 'sphere' && <sphereGeometry args={[0.5, 10, 8]} />}
      {geometry === 'cylinder' && <cylinderGeometry args={[0.5, 0.5, 1, 8]} />}
      {geometry === 'torus' && <torusGeometry args={[0.5, 0.12, 6, 12]} />}
      <primitive object={material} attach="material" />
      <Outlines thickness={0.025} color="#111111" />
    </mesh>
  );
};
