import { useEffect, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { RoundedBox } from "@react-three/drei";
import { MathUtils, type Group, type Mesh } from "three";

export type BuddyMood = "idle" | "loading" | "success" | "thinking";

type BuddyMascot3DProps = {
  size?: "small" | "medium" | "large";
  mode?: BuddyMood;
  interactive?: boolean;
  className?: string;
};

function BuddyModel({
  mode,
  isWaving,
}: {
  mode: BuddyMood;
  isWaving: boolean;
}) {
  const root = useRef<Group>(null);
  const head = useRef<Group>(null);
  const wavingArm = useRef<Group>(null);
  const leftEye = useRef<Mesh>(null);
  const rightEye = useRef<Mesh>(null);
  const { pointer } = useThree();
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useFrame((state, delta) => {
    const time = state.clock.elapsedTime;
    if (!reducedMotion && root.current) {
      const amplitude = mode === "loading" ? 0.045 : 0.018;
      root.current.position.y = Math.sin(time * 1.7) * amplitude;
      root.current.rotation.y = MathUtils.damp(root.current.rotation.y, pointer.x * 0.12, 3.5, delta);
    }
    if (!reducedMotion && head.current) {
      head.current.rotation.x = MathUtils.damp(head.current.rotation.x, -pointer.y * 0.055, 3.5, delta);
      head.current.rotation.z = MathUtils.damp(head.current.rotation.z, -pointer.x * 0.025, 3.5, delta);
    }

    const blink = !reducedMotion && Math.sin(time * 0.68) > 0.994 ? 0.14 : 1;
    if (leftEye.current) leftEye.current.scale.y = MathUtils.damp(leftEye.current.scale.y, blink, 18, delta);
    if (rightEye.current) rightEye.current.scale.y = MathUtils.damp(rightEye.current.scale.y, blink, 18, delta);

    if (wavingArm.current) {
      const wave = isWaving && !reducedMotion ? Math.sin(time * 10) * 0.34 : 0;
      wavingArm.current.rotation.z = MathUtils.damp(wavingArm.current.rotation.z, wave, 8, delta);
    }
  });

  const eyeColor = mode === "success" ? "#a9ffdd" : "#76efff";

  return (
    <group ref={root} position={[0, -0.1, 0]} scale={0.86}>
      <ambientLight intensity={1.25} />
      <directionalLight position={[3, 4, 5]} intensity={2.2} color="#ffffff" />
      <directionalLight position={[-3, 1, -2]} intensity={1.15} color="#42cfff" />

      {/* Legs and blue boots */}
      <RoundedBox args={[0.31, 0.38, 0.34]} radius={0.12} smoothness={4} position={[-0.24, -0.92, 0]}>
        <meshStandardMaterial color="#eaf5fb" roughness={0.27} />
      </RoundedBox>
      <RoundedBox args={[0.31, 0.38, 0.34]} radius={0.12} smoothness={4} position={[0.24, -0.92, 0]}>
        <meshStandardMaterial color="#eaf5fb" roughness={0.27} />
      </RoundedBox>
      <RoundedBox args={[0.43, 0.22, 0.48]} radius={0.1} smoothness={4} position={[-0.24, -1.14, 0.08]}>
        <meshStandardMaterial color="#087db9" metalness={0.22} roughness={0.25} />
      </RoundedBox>
      <RoundedBox args={[0.43, 0.22, 0.48]} radius={0.1} smoothness={4} position={[0.24, -1.14, 0.08]}>
        <meshStandardMaterial color="#087db9" metalness={0.22} roughness={0.25} />
      </RoundedBox>

      {/* Compact rounded body */}
      <RoundedBox args={[1.02, 0.91, 0.66]} radius={0.25} smoothness={6} position={[0, -0.34, 0]}>
        <meshStandardMaterial color="#f8fcff" metalness={0.1} roughness={0.24} />
      </RoundedBox>
      <RoundedBox args={[0.72, 0.13, 0.045]} radius={0.06} smoothness={4} position={[0, -0.78, 0.345]}>
        <meshStandardMaterial color="#20c7ed" emissive="#079bc9" emissiveIntensity={0.28} />
      </RoundedBox>

      {/* Union Jack badge on the chest */}
      <group position={[0.2, -0.28, 0.353]}>
        <RoundedBox args={[0.31, 0.23, 0.025]} radius={0.045} smoothness={4}>
          <meshStandardMaterial color="#ffffff" metalness={0.16} roughness={0.28} />
        </RoundedBox>
        <mesh position={[0, 0, 0.017]}>
          <boxGeometry args={[0.27, 0.19, 0.008]} />
          <meshBasicMaterial color="#174b91" />
        </mesh>
        <mesh position={[0, 0, 0.024]}>
          <boxGeometry args={[0.27, 0.045, 0.008]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
        <mesh position={[0, 0, 0.03]}>
          <boxGeometry args={[0.045, 0.19, 0.008]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
        <mesh position={[0, 0, 0.034]} rotation={[0, 0, 0.62]}>
          <boxGeometry args={[0.31, 0.027, 0.008]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
        <mesh position={[0, 0, 0.038]} rotation={[0, 0, -0.62]}>
          <boxGeometry args={[0.31, 0.027, 0.008]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
        <mesh position={[0, 0, 0.044]}>
          <boxGeometry args={[0.27, 0.018, 0.008]} />
          <meshBasicMaterial color="#e44456" />
        </mesh>
        <mesh position={[0, 0, 0.049]}>
          <boxGeometry args={[0.018, 0.19, 0.008]} />
          <meshBasicMaterial color="#e44456" />
        </mesh>
      </group>

      {/* Left arm holds a small English book */}
      <group position={[-0.58, -0.37, 0.06]} rotation={[0, 0, 0.38]}>
        <RoundedBox args={[0.25, 0.48, 0.24]} radius={0.11} smoothness={5} position={[0, -0.06, 0]}>
          <meshStandardMaterial color="#edf8ff" roughness={0.3} />
        </RoundedBox>
        <mesh position={[-0.015, -0.29, 0.08]}>
          <sphereGeometry args={[0.13, 24, 20]} />
          <meshStandardMaterial color="#16acd8" metalness={0.2} roughness={0.25} />
        </mesh>
      </group>
      <group position={[-0.78, -0.5, 0.43]} rotation={[0, 0, -0.15]}>
        <RoundedBox args={[0.34, 0.45, 0.12]} radius={0.055} smoothness={4}>
          <meshStandardMaterial color="#104b91" metalness={0.12} roughness={0.3} />
        </RoundedBox>
        <mesh position={[0, 0, 0.066]}>
          <boxGeometry args={[0.27, 0.37, 0.012]} />
          <meshStandardMaterial color="#f4fbff" roughness={0.45} />
        </mesh>
        <mesh position={[0, 0, 0.074]}>
          <boxGeometry args={[0.23, 0.012, 0.006]} />
          <meshBasicMaterial color="#36bfe8" />
        </mesh>
      </group>

      {/* Right arm waves on touch */}
      <group ref={wavingArm} position={[0.58, -0.32, 0.06]}>
        <RoundedBox args={[0.25, 0.48, 0.24]} radius={0.11} smoothness={5} position={[0.05, -0.06, 0]} rotation={[0, 0, -0.3]}>
          <meshStandardMaterial color="#edf8ff" roughness={0.3} />
        </RoundedBox>
        <mesh position={[0.12, -0.28, 0.09]}>
          <sphereGeometry args={[0.14, 24, 20]} />
          <meshStandardMaterial color="#16acd8" metalness={0.2} roughness={0.25} />
        </mesh>
      </group>

      {/* Head case, visor and friendly face */}
      <group ref={head} position={[0, 0.69, 0]}>
        <RoundedBox args={[1.52, 1.2, 0.9]} radius={0.34} smoothness={8}>
          <meshStandardMaterial color="#f9fcff" metalness={0.12} roughness={0.2} />
        </RoundedBox>

        <RoundedBox args={[1.23, 0.63, 0.14]} radius={0.21} smoothness={8} position={[0, -0.04, 0.49]}>
          <meshStandardMaterial color="#071a34" metalness={0.32} roughness={0.16} />
        </RoundedBox>
        <mesh ref={leftEye} position={[-0.28, 0.01, 0.575]} scale={[0.13, 0.15, 0.045]}>
          <sphereGeometry args={[1, 32, 24]} />
          <meshStandardMaterial color={eyeColor} emissive={eyeColor} emissiveIntensity={1.4} roughness={0.16} />
        </mesh>
        <mesh ref={rightEye} position={[0.28, 0.01, 0.575]} scale={[0.13, 0.15, 0.045]}>
          <sphereGeometry args={[1, 32, 24]} />
          <meshStandardMaterial color={eyeColor} emissive={eyeColor} emissiveIntensity={1.4} roughness={0.16} />
        </mesh>
        <RoundedBox args={[0.17, 0.055, 0.035]} radius={0.026} smoothness={5} position={[0, -0.22, 0.58]}>
          <meshStandardMaterial color="#a7f7ff" emissive="#3ecff0" emissiveIntensity={0.65} />
        </RoundedBox>

        {/* Headphone arch sits behind the head, never across the face */}
        <mesh position={[0, 0.12, -0.12]} rotation={[0, 0, 0]}>
          <torusGeometry args={[0.79, 0.065, 12, 48, Math.PI]} />
          <meshStandardMaterial color="#087eb9" metalness={0.34} roughness={0.22} />
        </mesh>
        <mesh position={[-0.79, -0.06, 0.02]}>
          <sphereGeometry args={[0.26, 32, 24]} />
          <meshStandardMaterial color="#087db9" metalness={0.3} roughness={0.22} />
        </mesh>
        <mesh position={[-0.79, -0.06, 0.18]} scale={[0.76, 0.76, 0.5]}>
          <sphereGeometry args={[0.22, 28, 20]} />
          <meshStandardMaterial color="#42d5f1" metalness={0.2} roughness={0.2} />
        </mesh>
        <mesh position={[0.79, -0.06, 0.02]}>
          <sphereGeometry args={[0.26, 32, 24]} />
          <meshStandardMaterial color="#087db9" metalness={0.3} roughness={0.22} />
        </mesh>
        <mesh position={[0.79, -0.06, 0.18]} scale={[0.76, 0.76, 0.5]}>
          <sphereGeometry args={[0.22, 28, 20]} />
          <meshStandardMaterial color="#42d5f1" metalness={0.2} roughness={0.2} />
        </mesh>

        {/* Graduation cap: centered; single short tassel on the right */}
        <RoundedBox args={[1.55, 0.12, 0.98]} radius={0.065} smoothness={5} position={[0, 0.69, 0.01]} rotation={[0.02, 0.1, 0]}>
          <meshStandardMaterial color="#082d68" metalness={0.18} roughness={0.26} />
        </RoundedBox>
        <RoundedBox args={[0.94, 0.25, 0.82]} radius={0.14} smoothness={6} position={[0, 0.53, -0.02]}>
          <meshStandardMaterial color="#103f7b" roughness={0.26} />
        </RoundedBox>
        <mesh position={[0.59, 0.62, 0.32]}>
          <sphereGeometry args={[0.06, 20, 16]} />
          <meshStandardMaterial color="#28c9eb" metalness={0.25} roughness={0.24} />
        </mesh>
        <mesh position={[0.62, 0.42, 0.34]} rotation={[0, 0, -0.08]}>
          <cylinderGeometry args={[0.018, 0.018, 0.34, 12]} />
          <meshStandardMaterial color="#26c6eb" metalness={0.2} roughness={0.24} />
        </mesh>
        <mesh position={[0.62, 0.24, 0.34]}>
          <sphereGeometry args={[0.055, 20, 16]} />
          <meshStandardMaterial color="#26c6eb" />
        </mesh>
      </group>
    </group>
  );
}

function BuddyFallback() {
  return (
    <div className="buddy-fallback" role="img" aria-label="Buddy, robô tutor de inglês">
      <span className="buddy-fallback__cap" />
      <span className="buddy-fallback__head">
        <span className="buddy-fallback__visor"><i /><i /><b /></span>
      </span>
      <span className="buddy-fallback__body"><span className="buddy-fallback__flag">🇬🇧</span></span>
      <span className="buddy-fallback__boots"><i /><i /></span>
    </div>
  );
}

export function BuddyMascot3D({
  size = "medium",
  mode = "idle",
  interactive = true,
  className = "",
}: BuddyMascot3DProps) {
  const [speechOpen, setSpeechOpen] = useState(false);
  const [isWaving, setIsWaving] = useState(false);

  function interact() {
    setSpeechOpen((open) => !open);
    setIsWaving(true);
    window.setTimeout(() => setIsWaving(false), 1400);
  }

  return (
    <div className={\`buddy-mascot buddy-mascot--\${size} \${className}\`.trim()}>
      <button
        className="buddy-mascot__canvas-button"
        type="button"
        disabled={!interactive}
        aria-label={interactive ? "Interagir com o Buddy, tutor de inglês" : "Buddy, tutor de inglês"}
        aria-pressed={interactive ? speechOpen : undefined}
        onClick={interact}
      >
        <Canvas
          frameloop={interactive || size === "large" || mode === "loading" ? "always" : "demand"}
          dpr={[1, 1.5]}
          camera={{ position: [0, 0.24, 5.1], fov: 36 }}
          gl={{ alpha: true, antialias: true, powerPreference: "low-power" }}
          fallback={<BuddyFallback />}
        >
          <BuddyModel mode={mode} isWaving={isWaving} />
        </Canvas>
      </button>
      {interactive && speechOpen ? (
        <span className="buddy-mascot__speech" role="status">
          Hello! Vamos aprender inglês juntos?
        </span>
      ) : null}
    </div>
  );
}
