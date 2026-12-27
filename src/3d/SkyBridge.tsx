import {OutlinedBox, ToonMesh, useToonMaterial} from './toonMaterials';

export const SkyBridge = ({frame}: {frame: number}) => {
  const cloud = useToonMaterial('#fff5da');
  return (
    <group>
      <color attach="background" args={['#85bce0']} />
      <mesh position={[0, -2.75, -0.5]} receiveShadow>
        <boxGeometry args={[12, 0.35, 3]} />
        <meshToonMaterial color="#c9ad85" />
      </mesh>
      <OutlinedBox args={[1.05, 0.18, 3.5]} color="#ac8b70" position={[0, -2.43, 0]} />
      {[-1.4, 0, 1.4].map((x) => (
        <OutlinedBox key={x} args={[0.14, 0.58, 0.16]} color="#d5ae78" position={[x, -2.02, 0.12]} />
      ))}
      {[-3, -1.3, 1.6, 3.2].map((x, index) => (
        <mesh key={x} position={[x, 1.3 + Math.sin(frame * 0.015 + index) * 0.05, -2.8]} scale={[1.7, 0.75, 0.55]}>
          <sphereGeometry args={[0.5, 8, 6]} />
          <primitive object={cloud} attach="material" />
        </mesh>
      ))}
      <ToonMesh geometry="sphere" color="#f6d98d" position={[-3.7, 3.4, -3]} scale={[0.5, 0.5, 0.3]} />
    </group>
  );
};
