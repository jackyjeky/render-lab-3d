import {TownNpcRig} from './TownNpcRig';
import {OutlinedBox, ToonMesh, useToonMaterial} from './toonMaterials';

const House = ({
  position,
  wall,
  roof,
  frame,
}: {
  position: [number, number, number];
  wall: string;
  roof: string;
  frame: number;
}) => {
  const roofMaterial = useToonMaterial(roof);
  return (
    <group position={position}>
      <OutlinedBox args={[1.72, 1.72, 1.08]} color={wall} position={[0, -1.68, 0]} />
      <mesh position={[0, -0.63, 0]} rotation={[0, Math.PI / 4, 0]} castShadow receiveShadow>
        <coneGeometry args={[1.34, 1.12, 4]} />
        <primitive object={roofMaterial} attach="material" />
      </mesh>
      {[-0.43, 0.43].map((x) => (
        <group key={x}>
          <OutlinedBox args={[0.38, 0.52, 0.08]} color="#4b5052" position={[x, -1.48, 0.56]} />
          <OutlinedBox args={[0.07, 0.58, 0.1]} color="#d5bb83" position={[x, -1.48, 0.62]} />
          <OutlinedBox args={[0.44, 0.06, 0.11]} color="#d5bb83" position={[x, -1.48, 0.62]} />
        </group>
      ))}
      <OutlinedBox args={[0.52, 0.76, 0.1]} color="#795849" position={[0, -2.14, 0.57]} />
      <mesh position={[0.42, -0.99 + Math.sin(frame * 0.08) * 0.015, 0.22]}>
        <boxGeometry args={[0.13, 0.13, 0.12]} />
        <meshBasicMaterial color="#ffd77f" />
      </mesh>
    </group>
  );
};

export const BellTowerSquare = ({frame}: {frame: number}) => {
  const bronze = useToonMaterial('#9a662b');
  const stone = useToonMaterial('#d6bd94');
  const cobble = useToonMaterial('#b9a587');
  const paleCobble = useToonMaterial('#d2b994');
  const lantern = useToonMaterial('#ffd77f');
  const towerRoof = useToonMaterial('#66555a');

  return (
    <group>
      <mesh position={[0, -2.68, -4]} castShadow receiveShadow>
        <boxGeometry args={[22, 0.24, 24]} />
        <primitive object={stone} attach="material" />
      </mesh>
      {Array.from({length: 13}, (_, row) =>
        Array.from({length: 13}, (_, column) => {
          const x = (column - 6) * 0.43 + ((row % 2) * 0.19);
          const z = 2.5 - row * 0.53;
          const variation = ((row * 7 + column * 3) % 5) * 0.012;
          return (
            <mesh
              key={`${row}-${column}`}
              position={[x, -2.535 + variation, z]}
              rotation={[0, ((row + column) % 3) * 0.025, 0]}
              castShadow={false}
              receiveShadow
            >
              <boxGeometry args={[0.39, 0.055, 0.47]} />
              <primitive object={(row + column) % 4 === 0 ? paleCobble : cobble} attach="material" />
            </mesh>
          );
        }),
      )}

      <House position={[-2.5, 0, -2.1]} wall="#dfad79" roof="#8a5146" frame={frame} />
      <House position={[2.5, 0, -2.1]} wall="#b8c29b" roof="#526c62" frame={frame + 2} />
      <group position={[-3.3, -0.05, -6]} scale={0.78}>
        <House position={[0, 0, 0]} wall="#c6a58c" roof="#6b586d" frame={frame + 4} />
      </group>
      <group position={[3.3, -0.05, -6]} scale={0.78}>
        <House position={[0, 0, 0]} wall="#d9c18b" roof="#75614b" frame={frame + 6} />
      </group>

      <group position={[0, -0.15, -3.15]}>
        <OutlinedBox args={[1.55, 5.15, 1.06]} color="#777074" position={[0, -0.02, 0]} />
        <OutlinedBox args={[1.82, 0.24, 1.3]} color="#d0aa68" position={[0, 2.62, 0]} />
        <OutlinedBox args={[1.25, 0.16, 1.12]} color="#695c5e" position={[0, 2.81, 0]} />
        <OutlinedBox args={[0.38, 1.65, 0.24]} color="#8b817d" position={[0, 1.35, 0.58]} />
        <OutlinedBox args={[1.73, 0.1, 0.1]} color="#d7bc82" position={[0, 1.95, 0.58]} />
        <mesh position={[0, 3.53, -0.03]}>
          <cylinderGeometry args={[0.74, 0.53, 1.02, 10]} />
          <primitive object={bronze} attach="material" />
        </mesh>
        <mesh position={[0, 3.03, -0.03]}>
          <cylinderGeometry args={[0.55, 0.7, 0.18, 10]} />
          <primitive object={bronze} attach="material" />
        </mesh>
        <ToonMesh geometry="sphere" color="#aa7735" position={[0, 4.1, -0.03]} scale={[0.72, 0.18, 0.72]} />
        <mesh position={[0, 4.28, -0.03]}>
          <coneGeometry args={[0.63, 0.92, 8]} />
          <primitive object={towerRoof} attach="material" />
        </mesh>
        {[-0.73, 0.73].map((x) => (
          <OutlinedBox key={x} args={[0.14, 0.55, 0.15]} color="#bd9558" position={[x, 3.25, 0]} />
        ))}
      </group>

      {[-1.72, 1.72].map((x, index) => (
        <group key={x} position={[x, 0, 0.45 - index * 2.4]}>
          <mesh position={[0, -1.16, 0]} castShadow>
            <cylinderGeometry args={[0.08, 0.12, 2.65, 8]} />
            <meshToonMaterial color="#59483c" />
          </mesh>
          <mesh position={[0, 0.2, 0]}>
            <boxGeometry args={[0.4, 0.55, 0.4]} />
            <primitive object={lantern} attach="material" />
          </mesh>
          <OutlinedBox args={[0.55, 0.1, 0.55]} color="#4a4136" position={[0, 0.53, 0]} />
          <pointLight position={[0, 0.12, 0]} color="#ffd77f" intensity={0.28} distance={3} />
        </group>
      ))}

      {[-2.4, 2.4].map((x, side) => (
        <group key={x} position={[x, 0, 0.3]}>
          {Array.from({length: 6}, (_, index) => (
            <OutlinedBox
              key={index}
              args={[0.11, 0.52, 0.12]}
              color="#a9845e"
              position={[0, -2.25, -index * 0.48]}
            />
          ))}
          <mesh position={[0, -2.05, -1.2]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.045, 0.045, 2.7, 6]} />
            <meshToonMaterial color="#a9845e" />
          </mesh>
        </group>
      ))}

      <group position={[-2.05, -1.42, -2.15]} scale={0.45}>
        <TownNpcRig role="baker" expression="blink" frame={frame} />
      </group>
      <group position={[2.02, -1.42, -2.25]} scale={0.45}>
        <TownNpcRig role="elder" expression="smirk" frame={frame + 3} />
      </group>
      <group position={[2.9, -1.65, -4.3]} scale={0.38}>
        <TownNpcRig role="blacksmith" expression="determined" frame={frame + 5} />
      </group>
    </group>
  );
};
