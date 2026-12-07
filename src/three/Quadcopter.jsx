import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

const ARM = 1.05;
export const ROTOR_POS = [
  [ARM, 0, ARM],
  [-ARM, 0, ARM],
  [-ARM, 0, -ARM],
  [ARM, 0, -ARM],
];

/** One rotor with B blades. omega in rad/s (already slowed for display). */
function Rotor({ position, blades, omega, dir, paused, highlight, stepTick = 0 }) {
  const ref = useRef();
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    // one step = 1/30 s of (slowed) rotation
    if (ref.current) ref.current.rotation.y += dir * omega / 30;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stepTick]);
  useFrame((_, dt) => {
    if (!paused && ref.current) ref.current.rotation.y += dir * omega * Math.min(dt, 0.05);
  });
  const bladeMat = useMemo(() => new THREE.MeshStandardMaterial({ color: highlight ? "#f5b942" : "#c9d6ea", metalness: 0.3, roughness: 0.35 }), [highlight]);
  return (
    <group position={position}>
      {/* motor */}
      <mesh position={[0, 0.06, 0]} castShadow>
        <cylinderGeometry args={[0.13, 0.15, 0.2, 24]} />
        <meshStandardMaterial color="#1b2a44" metalness={0.7} roughness={0.3} />
      </mesh>
      {/* guard ring */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0.17, 0]}>
        <torusGeometry args={[0.66, 0.025, 8, 48]} />
        <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={0.35} />
      </mesh>
      <group ref={ref} position={[0, 0.19, 0]}>
        {Array.from({ length: blades }).map((_, i) => (
          <group key={i} rotation={[0, (i * 2 * Math.PI) / blades, 0]}>
            <mesh position={[0.31, 0, 0]} rotation={[0.18 * dir, 0, 0]} material={bladeMat} castShadow>
              <boxGeometry args={[0.6, 0.015, 0.09]} />
            </mesh>
          </group>
        ))}
        <mesh>
          <cylinderGeometry args={[0.05, 0.05, 0.06, 12]} />
          <meshStandardMaterial color="#f5b942" />
        </mesh>
      </group>
    </group>
  );
}

/**
 * Quadcopter. rpms: per-rotor RPM. slow: display slow-down factor (rotation shown at 1/slow speed).
 */
export default function Quadcopter({ rpms = [6000, 6000, 6000, 6000], blades = 2, slow = 100, paused = false, highlightRotor = null, scale = 1, stepTick = 0, ...props }) {
  return (
    <group scale={scale} {...props}>
      {/* body */}
      <mesh castShadow>
        <boxGeometry args={[0.7, 0.18, 0.95]} />
        <meshStandardMaterial color="#22324f" metalness={0.5} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.12, 0.05]}>
        <boxGeometry args={[0.46, 0.08, 0.55]} />
        <meshStandardMaterial color="#2d4269" metalness={0.4} roughness={0.4} />
      </mesh>
      {/* camera pod */}
      <mesh position={[0, -0.1, 0.42]}>
        <sphereGeometry args={[0.11, 20, 16]} />
        <meshStandardMaterial color="#0b1222" metalness={0.8} roughness={0.2} />
      </mesh>
      {/* status LEDs */}
      <mesh position={[0.2, 0.02, 0.48]}>
        <sphereGeometry args={[0.035, 8, 8]} />
        <meshStandardMaterial color="#2fbf71" emissive="#2fbf71" emissiveIntensity={2} />
      </mesh>
      <mesh position={[-0.2, 0.02, 0.48]}>
        <sphereGeometry args={[0.035, 8, 8]} />
        <meshStandardMaterial color="#f2545b" emissive="#f2545b" emissiveIntensity={2} />
      </mesh>
      {/* arms */}
      {[Math.PI / 4, -Math.PI / 4].map((a) => (
        <mesh key={a} rotation={[0, a, 0]}>
          <boxGeometry args={[ARM * 2 * Math.SQRT2, 0.06, 0.1]} />
          <meshStandardMaterial color="#1b2a44" metalness={0.6} roughness={0.35} />
        </mesh>
      ))}
      {/* landing skids */}
      {[-0.28, 0.28].map((x) => (
        <mesh key={x} position={[x, -0.25, 0]}>
          <boxGeometry args={[0.04, 0.04, 0.9]} />
          <meshStandardMaterial color="#3a4f74" />
        </mesh>
      ))}
      {ROTOR_POS.map((p, i) => (
        <Rotor
          key={i}
          position={p}
          blades={blades}
          omega={((rpms[i] / 60) * 2 * Math.PI) / slow}
          dir={i % 2 === 0 ? 1 : -1}
          paused={paused}
          highlight={highlightRotor === i}
          stepTick={stepTick}
        />
      ))}
    </group>
  );
}

/** Expanding rings emitted at `rate` per second (display time), fading as they grow. */
export function SoundRings({ rate = 2, maxR = 4, speed = 1.6, paused = false, color = "#38bdf8", count = 8, y = 0, vertical = false }) {
  const group = useRef();
  const t = useRef(0);
  useFrame((_, dt) => {
    if (!paused) t.current += Math.min(dt, 0.05);
    if (!group.current) return;
    const period = 1 / Math.max(rate, 0.05);
    group.current.children.forEach((m, i) => {
      const age = (t.current - i * period) % (count * period);
      const a = age < 0 ? age + count * period : age;
      const r = 0.3 + a * speed;
      m.scale.setScalar(r);
      m.material.opacity = Math.max(0, 0.55 * (1 - r / maxR));
      m.visible = r < maxR;
    });
  });
  return (
    <group ref={group} position={[0, y, 0]} rotation={vertical ? [0, 0, 0] : [Math.PI / 2, 0, 0]}>
      {Array.from({ length: count }).map((_, i) => (
        <mesh key={i}>
          <torusGeometry args={[1, 0.012, 6, 96]} />
          <meshBasicMaterial color={color} transparent opacity={0.4} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}
