"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { Suspense, useMemo, useRef } from "react";
import * as THREE from "three";

function Core() {
  const group = useRef<THREE.Group>(null);
  const inner = useRef<THREE.Mesh>(null);

  useFrame((state, delta) => {
    if (group.current) {
      group.current.rotation.y += delta * 0.22;
      group.current.rotation.x = Math.sin(state.clock.elapsedTime * 0.24) * 0.12;
    }
    if (inner.current) {
      inner.current.rotation.y -= delta * 0.35;
      inner.current.rotation.z += delta * 0.08;
    }
  });

  return (
    <group ref={group}>
      <mesh>
        <icosahedronGeometry args={[1.7, 1]} />
        <meshStandardMaterial color="#15151b" metalness={0.95} roughness={0.28} flatShading />
      </mesh>
      <mesh scale={1.008}>
        <icosahedronGeometry args={[1.7, 1]} />
        <meshBasicMaterial color="#f5223a" wireframe transparent opacity={0.45} />
      </mesh>
      <mesh ref={inner} scale={0.62}>
        <icosahedronGeometry args={[1.7, 0]} />
        <meshBasicMaterial color="#ff6a78" wireframe transparent opacity={0.35} />
      </mesh>
      <mesh scale={1.55}>
        <icosahedronGeometry args={[1.7, 0]} />
        <meshBasicMaterial color="#ffffff" wireframe transparent opacity={0.05} />
      </mesh>
    </group>
  );
}

function Rings() {
  const group = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    if (group.current) group.current.rotation.z += delta * 0.1;
  });
  return (
    <group ref={group} rotation={[Math.PI / 2.35, 0, 0]}>
      <mesh>
        <torusGeometry args={[2.75, 0.006, 8, 128]} />
        <meshBasicMaterial color="#f5223a" transparent opacity={0.55} />
      </mesh>
      <mesh rotation={[0.6, 0.2, 0]}>
        <torusGeometry args={[3.2, 0.004, 8, 128]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.16} />
      </mesh>
    </group>
  );
}

function Dust() {
  const geometry = useMemo(() => {
    const count = 260;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      const radius = 2.4 + Math.random() * 3.4;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = radius * Math.cos(phi) * 0.6;
      positions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
    }
    const buffer = new THREE.BufferGeometry();
    buffer.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    return buffer;
  }, []);

  const points = useRef<THREE.Points>(null);
  useFrame((_, delta) => {
    if (points.current) points.current.rotation.y += delta * 0.04;
  });

  return (
    <points ref={points} geometry={geometry}>
      <pointsMaterial color="#ff8a95" size={0.028} transparent opacity={0.7} sizeAttenuation />
    </points>
  );
}

export default function HeroCanvas() {
  return (
    <Canvas
      dpr={[1, 1.7]}
      camera={{ position: [0, 0, 6.2], fov: 42 }}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      style={{ pointerEvents: "none" }}
    >
      <ambientLight intensity={0.45} />
      <pointLight position={[3.5, 2.5, 4]} intensity={48} color="#ff3547" distance={14} />
      <pointLight position={[-4, -2, -2]} intensity={22} color="#7d8794" distance={16} />
      <Suspense fallback={null}>
        <Core />
        <Rings />
        <Dust />
      </Suspense>
    </Canvas>
  );
}
