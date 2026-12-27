import {useMemo} from 'react';
import * as THREE from 'three';

const vertexShader = `
  varying float worldHeight;
  void main() {
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    worldHeight = normalize(worldPosition.xyz - cameraPosition).y;
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const fragmentShader = `
  varying float worldHeight;
  void main() {
    vec3 horizon = vec3(0.91, 0.81, 0.67);
    vec3 paleSky = vec3(0.63, 0.81, 0.90);
    vec3 zenith = vec3(0.23, 0.55, 0.79);
    float horizonBlend = smoothstep(-0.28, 0.25, worldHeight);
    float zenithBlend = smoothstep(0.18, 0.92, worldHeight);
    vec3 color = mix(horizon, paleSky, horizonBlend);
    color = mix(color, zenith, zenithBlend * 0.82);
    gl_FragColor = vec4(color, 1.0);
  }
`;

export const SkyDome = () => {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader,
        fragmentShader,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      }),
    [],
  );

  return (
    <mesh position={[0, 0, 0]} scale={100} renderOrder={-10} frustumCulled={false}>
      <sphereGeometry args={[1, 24, 16]} />
      <primitive object={material} attach="material" />
    </mesh>
  );
};
