import {useMemo} from 'react';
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

const outlineVertexShader = `
  uniform float outlineWidth;
  void main() {
    vec3 expanded = position + normal * outlineWidth;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(expanded, 1.0);
  }
`;

const outlineFragmentShader = `
  uniform vec3 outlineColor;
  void main() {
    gl_FragColor = vec4(outlineColor, 1.0);
  }
`;

export const useToonMaterial = (color: THREE.ColorRepresentation) =>
  useMemo(() => new THREE.MeshToonMaterial({color, gradientMap}), [color]);

export const useOutlineMaterial = (color = '#191721') =>
  useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          outlineColor: {value: new THREE.Color(color)},
          outlineWidth: {value: 0.035},
        },
        vertexShader: outlineVertexShader,
        fragmentShader: outlineFragmentShader,
        side: THREE.BackSide,
      }),
    [color],
  );

export const OutlinedBox = ({
  args,
  color,
  position,
  scale = 1,
  rotation,
}: {
  args: [number, number, number];
  color: THREE.ColorRepresentation;
  position?: [number, number, number];
  scale?: number;
  rotation?: [number, number, number];
}) => {
  const toon = useToonMaterial(color);
  const outline = useOutlineMaterial();
  return (
    <group position={position} rotation={rotation}>
      <mesh castShadow receiveShadow>
        <boxGeometry args={args} />
        <primitive object={toon} attach="material" />
      </mesh>
      <mesh scale={scale * 1.055} renderOrder={1}>
        <boxGeometry args={args} />
        <primitive object={outline} attach="material" />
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
    </mesh>
  );
};
