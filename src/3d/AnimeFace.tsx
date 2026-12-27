import {SoftBox, SoftMesh} from './toonMaterials';
import type {Expression} from '../episode';

export const AnimeFace = ({
  expression,
  eyeColor = '#d29532',
}: {
  expression: Expression;
  eyeColor?: string;
}) => {
  const blink = expression === 'blink';
  const shocked = expression === 'shock';
  const browAngle = expression === 'determined' ? -0.16 : expression === 'smirk' ? 0.12 : shocked ? 0 : -0.04;
  const eyeHeight = blink ? 0.035 : shocked ? 0.31 : 0.24;

  return (
    <group position={[0, 2.49, 0.34]}>
      {[-0.2, 0.2].map((x, index) => (
        <group key={x} position={[x, 0.02, 0]}>
          <SoftBox
            args={[0.205, eyeHeight, 0.075]}
            color="#fffdf3"
            position={[0, 0, 0.015]}
          />
          {!blink && (
            <>
              <SoftMesh geometry="sphere" color={eyeColor} position={[0, -0.005, 0.065]} scale={[0.105, 0.155, 0.035]} />
              <SoftMesh geometry="sphere" color="#24202a" position={[0, -0.02, 0.093]} scale={[0.054, 0.102, 0.024]} />
              <SoftMesh geometry="sphere" color="#ffffff" position={[-0.025, 0.055, 0.119]} scale={[0.033, 0.042, 0.018]} />
              <SoftMesh geometry="sphere" color="#fff4c9" position={[0.035, -0.055, 0.116]} scale={[0.017, 0.022, 0.012]} />
            </>
          )}
          <SoftBox
            args={[0.24, 0.055, 0.045]}
            color="#403342"
            position={[0, 0.205, 0.04]}
            rotation={[0, 0, index === 0 ? browAngle : -browAngle]}
          />
          <SoftBox
            args={[0.23, 0.025, 0.035]}
            color="#49353b"
            position={[0, eyeHeight / 2 + 0.025, 0.075]}
            rotation={[0, 0, index === 0 ? -0.08 : 0.08]}
          />
        </group>
      ))}
      {shocked ? (
        <SoftMesh geometry="sphere" color="#572f3d" position={[0, -0.28, 0.065]} scale={[0.075, 0.105, 0.035]} />
      ) : (
        <SoftBox
          args={[expression === 'smirk' ? 0.22 : 0.16, 0.045, 0.04]}
          color="#743b43"
          position={[expression === 'smirk' ? 0.035 : 0, -0.28, 0.055]}
          rotation={[0, 0, expression === 'smirk' ? -0.16 : 0]}
        />
      )}
    </group>
  );
};
