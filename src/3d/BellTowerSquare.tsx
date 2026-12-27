import {OutlinedBox, ToonMesh, useToonMaterial} from './toonMaterials';

export const BellTowerSquare = ({frame}: {frame: number}) => {
  const bronze = useToonMaterial('#9a662b');
  const glass = useToonMaterial('#63d5dc');
  return (
    <group>
      <color attach="background" args={['#c5d7db']} />
      <OutlinedBox args={[12, 0.4, 6]} color="#b69b7c" position={[0, -2.75, -0.4]} />
      <OutlinedBox args={[1.5, 3.2, 0.8]} color="#796e71" position={[0, -0.95, -2.1]} />
      <OutlinedBox args={[1.9, 0.28, 1.05]} color="#d0aa68" position={[0, 0.78, -2.1]} />
      <mesh position={[0, 1.45 + Math.sin(frame * 0.03) * 0.025, -2.12]}>
        <cylinderGeometry args={[0.76, 0.55, 1.12, 10]} />
        <primitive object={bronze} attach="material" />
      </mesh>
      <mesh position={[0, 0.87, -2.08]}>
        <cylinderGeometry args={[0.58, 0.74, 0.18, 10]} />
        <primitive object={bronze} attach="material" />
      </mesh>
      <mesh position={[0, 1.8, -2.08]}>
        <sphereGeometry args={[0.13, 8, 6]} />
        <primitive object={bronze} attach="material" />
      </mesh>
      {[-3.3, 3.2].map((x, index) => (
        <group key={x}>
          <OutlinedBox args={[1.55, 1.45, 0.75]} color={index === 0 ? '#d29268' : '#8b9884'} position={[x, -1.85, -1.65]} />
          <mesh position={[x, -1.75, -1.24]}>
            <boxGeometry args={[0.53, 0.58, 0.06]} />
            <primitive object={glass} attach="material" />
          </mesh>
          <OutlinedBox args={[1.78, 0.28, 0.88]} color="#735d54" position={[x, -1, -1.65]} />
        </group>
      ))}
      {[-2, -0.8, 0.8, 2].map((x, index) => (
        <ToonMesh key={x} geometry="sphere" color="#8aa5b0" position={[x, -2.2, -0.3]} scale={[0.11, 0.16, 0.1 + (index % 2) * 0.1]} />
      ))}
      {[-1.05, 1.05].map((x) => (
        <OutlinedBox key={x} args={[0.1, 0.38, 0.12]} color="#e8c98b" position={[x, -2.15, 0.3]} />
      ))}
    </group>
  );
};
