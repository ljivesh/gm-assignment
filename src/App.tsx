import { Canvas } from "@react-three/fiber";
import { OrbitControls, Grid } from "@react-three/drei";

export default function App() {
  return (
    <div className="app">
      <header>
        <h1>Placeholder</h1>
        <p>Starter scene. The real tool replaces this.</p>
      </header>
      <Canvas camera={{ position: [6, 5, 8], fov: 50 }}>
        <ambientLight intensity={0.6} />
        <directionalLight position={[5, 10, 5]} intensity={1.2} />
        <mesh position={[0, 1, 0]}>
          <boxGeometry args={[4, 2, 3]} />
          <meshStandardMaterial color="#c9b79c" />
        </mesh>
        <Grid args={[20, 20]} cellColor="#888" sectionColor="#444" infiniteGrid />
        <OrbitControls makeDefault />
      </Canvas>
    </div>
  );
}
