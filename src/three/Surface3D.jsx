import { useMemo } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, Html } from "@react-three/drei";
import * as THREE from "three";
import * as d3 from "d3";

/**
 * 3D height surface. values: Float32Array rows*cols in [0, 1] (row = y index, col = x index).
 * The height and the colour encode the same value; the 2D chart stays the reference reading.
 */
export default function Surface3D({ values, rows, cols, xLabel, yLabel, zLabel, interp = d3.interpolateViridis, xTicks = [], yTicks = [], height = 420, marker = null }) {
  const geom = useMemo(() => {
    const W = 10;
    const D = 6;
    const H = 3;
    const g = new THREE.PlaneGeometry(W, D, cols - 1, rows - 1);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        // PlaneGeometry vertex order: rows from top (far, -z after rotation) to bottom
        const vi = r * cols + c;
        const dataRow = rows - 1 - r;
        const v = Math.max(0, Math.min(1, values[dataRow * cols + c]));
        pos.setY(vi, v * H);
        const col = d3.rgb(interp(v));
        colors[vi * 3] = col.r / 255;
        colors[vi * 3 + 1] = col.g / 255;
        colors[vi * 3 + 2] = col.b / 255;
      }
    }
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    g.computeVertexNormals();
    return g;
  }, [values, rows, cols, interp]);

  return (
    <div className="scene" style={{ height }}>
      <Canvas camera={{ position: [5.5, 6, 8.5], fov: 45 }} dpr={[1, 2]}>
        <ambientLight intensity={0.8} />
        <directionalLight position={[5, 10, 5]} intensity={1.1} />
        <mesh geometry={geom}>
          <meshStandardMaterial vertexColors side={THREE.DoubleSide} roughness={0.6} metalness={0.05} />
        </mesh>
        <mesh geometry={geom} position={[0, 0.002, 0]}>
          <meshBasicMaterial wireframe color="#ffffff" transparent opacity={0.06} />
        </mesh>
        <gridHelper args={[10, 10, "#2b3e60", "#1e2c45"]} position={[0, -0.01, 0]} scale={[1, 1, 0.6]} />
        <Html position={[0, -0.2, 3.9]} center style={{ color: "#a9b8cf", fontSize: 12, whiteSpace: "nowrap" }}>{xLabel} →</Html>
        <Html position={[-5.8, -0.2, 0]} center style={{ color: "#a9b8cf", fontSize: 12, whiteSpace: "nowrap" }}>{yLabel} →</Html>
        <Html position={[-5.2, 3.3, -3]} center style={{ color: "#a9b8cf", fontSize: 12, whiteSpace: "nowrap" }}>↑ {zLabel}</Html>
        {xTicks.map((t) => (
          <Html key={"x" + t.label} position={[-5 + t.pos * 10, -0.1, 3.3]} center style={{ color: "#74869f", fontSize: 10 }}>{t.label}</Html>
        ))}
        {yTicks.map((t) => (
          <Html key={"y" + t.label} position={[-5.3, -0.1, 3 - t.pos * 6]} center style={{ color: "#74869f", fontSize: 10 }}>{t.label}</Html>
        ))}
        {marker && (
          <mesh position={[-5 + marker.x * 10, marker.z * 3 + 0.25, 3 - marker.y * 6]}>
            <octahedronGeometry args={[0.2]} />
            <meshStandardMaterial color="#f5b942" emissive="#f5b942" emissiveIntensity={0.6} />
          </mesh>
        )}
        <OrbitControls enablePan={false} minDistance={6} maxDistance={22} maxPolarAngle={Math.PI / 2.05} />
      </Canvas>
      <div className="scene-hint">drag to orbit · scroll to zoom</div>
    </div>
  );
}
