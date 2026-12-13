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

function RobotScene({ mode, isWaving }: { mode: BuddyMood; isWaving: boolean }) {
  const root = useRef<Group>(null);
  const head = useRef<Group>(null);
  const rightArm = useRef<Group>(null);
  const leftEye = useRef<Mesh>(null);
  const rightEye = useRef<Mesh>(null);
  const { pointer } = useThree();
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useFrame((state, delta) => {
    const time = state.clock.elapsedTime;
    if (root.current && !reducedMotion) {
      const speed = mode === "loading" ? 1.5 : 1;
      root.current.position.y = Math.sin(time * speed * 1.8) * (mode === "loading" ? 0.055 : 0.025);
      root.current.rotation.y = MathUtils.damp(root.current.rotation.y, pointer.x * 0.22, 4, delta);
      root.current.rotation.z = MathUtils.damp(root.current.rotation.z, -pointer.x * 0.035, 4, delta);
    }
    if (head.current && !reducedMotion) {
      head.current.rotation.x = MathUtils.damp(head.current.rotation.x, -pointer.y * 0.1, 4, delta);
    }
    if (rightArm.current) {
      const wave = isWaving && !reducedMotion ? Math.sin(time * 10) * 0.38 : 0;
      rightArm.current.rotation.z = MathUtils.damp(rightArm.current.rotation.z, wave, 9, delta);
    }
    const blink = Math.sin(time * 0.72) > 0.994 ? 0.12 : 1;
    if (leftEye.current) leftEye.current.scale.y = MathUtils.damp(leftEye.current.scale.y, reducedMotion ? 1 : blink, 18, delta);
    if (rightEye.current) rightEye.current.scale.y = MathUtils.damp(rightEye.current.scale.y, reducedMotion ? 1 : blink, 18, delta);
  });

  const eyeColor = mode === "success" ? "#a6ffda" : "#83efff";

  return (
    <group ref={root} position={[0, -0.16, 0]} scale={0.94}>
      <ambientLight intensity={1.1} />
      <directionalLight position={[3, 4, 5]} intensity={2.1} color="#ffffff" />
      <directionalLight position={[-3, 1, -2]} intensity={0.9} color="#61cfff" />

      {/* Pernas e botas */}
      <RoundedBox args={[0.3, 0.42, 0.34]} radius={0.12} smoothness={3} position={[-0.24, -0.48, 0]}>
        <meshStandardMaterial color="#dcecf4" roughness={0.36} />
      </RoundedBox>
      <RoundedBox args={[0.3, 0.42, 0.34]} radius={0.12} smoothness={3} position={[0.24, -0.48, 0]}>
        <meshStandardMaterial color="#dcecf4" roughness={0.36} />
      </RoundedBox>
      <RoundedBox args={[0.4, 0.18, 0.5]} radius={0.08} smoothness={3} position={[-0.24, -0.68, 0.08]}>
        <meshStandardMaterial color="#168bc8" metalness={0.2} roughness={0.28} />
      </RoundedBox>
      <RoundedBox args={[0.4, 0.18, 0.5]} radius={0.08} smoothness={3} position={[0.24, -0.68, 0.08]}>
        <meshStandardMaterial color="#168bc8" metalness={0.2} roughness={0.28} />
      </RoundedBox>

      {/* Corpo */}
      <RoundedBox args={[0.96, 0.86, 0.57]} radius={0.23} smoothness={5} position={[0, 0.02, 0]}>
        <meshStandardMaterial color="#f7fbff" metalness={0.12} roughness={0.28} />
      </RoundedBox>
      <RoundedBox args={[0.68, 0.57, 0.055]} radius={0.13} smoothness={4} position={[0, 0.01, 0.31]}>
        <meshStandardMaterial color="#1478bd" metalness={0.12} roughness={0.3} />
      </RoundedBox>

      {/* Bandeira britânica estilizada no peito */}
      <mesh position={[0.18, 0.12, 0.345]}>
        <boxGeometry args={[0.28, 0.19, 0.012]} />
        <meshBasicMaterial color="#194d91" />
      </mesh>
      <mesh position={[0.18, 0.12, 0.355]}>
        <boxGeometry args={[0.28, 0.045, 0.01]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>
      <mesh position={[0.18, 0.12, 0.362]}>
        <boxGeometry args={[0.045, 0.19, 0.01]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>
      <mesh position={[0.18, 0.12, 0.363]} rotation={[0, 0, 0.59]}>
        <boxGeometry args={[0.34, 0.035, 0.008]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>
      <mesh position={[0.18, 0.12, 0.364]} rotation={[0, 0, -0.59]}>
        <boxGeometry args={[0.34, 0.035, 0.008]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>
      <mesh position={[0.18, 0.12, 0.369]}>
        <boxGeometry args={[0.28, 0.018, 0.008]} />
        <meshBasicMaterial color="#e34a58" />
      </mesh>
      <mesh position={[0.18, 0.12, 0.376]}>
        <boxGeometry args={[0.018, 0.19, 0.008]} />
        <meshBasicMaterial color="#e34a58" />
      </mesh>

      {/* Braços, mãos e livro */}
      <mesh position={[-0.56, 0.03, 0.03]} rotation={[0, 0, -0.42]}>
        <capsuleGeometry args={[0.11, 0.43, 4, 8]} />
        <meshStandardMaterial color="#e7f5fb" roughness={0.34} />
      </mesh>
      <mesh position={[-0.61, -0.22, 0.14]}>
        <sphereGeometry args={[0.16, 24, 18]} />
        <meshStandardMaterial color="#20bde8" metalness={0.15} roughness={0.24} />
      </mesh>
      <RoundedBox args={[0.34, 0.43, 0.09]} radius={0.06} smoothness={3} position={[-0.49, -0.12, 0.28]} rotation={[0, 0, -0.16]}>
        <meshStandardMaterial color="#103f78" roughness={0.34} />
      </RoundedBox>
      <mesh position={[-0.49, -0.12, 0.335]}>
        <boxGeometry args={[0.28, 0.018, 0.012]} />
        <meshBasicMaterial color="#f3fbff" />
      </mesh>
      <mesh position={[-0.49, -0.045, 0.335]}>
        <boxGeometry args={[0.22, 0.014, 0.012]} />
        <meshBasicMaterial color="#79dafa" />
      </mesh>
      <mesh position={[-0.49, -0.195, 0.335]}>
        <boxGeometry args={[0.19, 0.014, 0.012]} />
        <meshBasicMaterial color="#79dafa" />
      </mesh>

      <group ref={rightArm} position={[0.52, 0.06, 0.02]}>
        <mesh position={[0.04, 0, 0]} rotation={[0, 0, 0.34]}>
          <capsuleGeometry args={[0.11, 0.43, 4, 8]} />
          <meshStandardMaterial color="#e7f5fb" roughness={0.34} />
        </mesh>
        <mesh position={[0.11, -0.21, 0.14]}>
          <sphereGeometry args={[0.15, 24, 18]} />
          <meshStandardMaterial color="#20bde8" metalness={0.15} roughness={0.24} />
        </mesh>
      </group>

      {/* Cabeça e visor */}
      <group ref={head} position={[0, 0.94, 0]}>
        <mesh scale={[0.79, 0.68, 0.62]}>
          <sphereGeometry args={[1, 40, 32]} />
          <meshStandardMaterial color="#f5fbff" metalness={0.14} roughness={0.22} />
        </mesh>
        <RoundedBox args={[1.18, 0.64, 0.17]} radius={0.2} smoothness={5} position={[0, -0.05, 0.51]}>
          <meshStandardMaterial color="#071b37" metalness={0.28} roughness={0.2} />
        </RoundedBox>
        <mesh ref={leftEye} position={[-0.27, 0, 0.61]} scale={[0.095, 0.16, 0.05]}>
          <sphereGeometry args={[1, 24, 16]} />
          <meshStandardMaterial color={eyeColor} emissive={eyeColor} emissiveIntensity={1.3} roughness={0.18} />
        </mesh>
        <mesh ref={rightEye} position={[0.27, 0, 0.61]} scale={[0.095, 0.16, 0.05]}>
          <sphereGeometry args={[1, 24, 16]} />
          <meshStandardMaterial color={eyeColor} emissive={eyeColor} emissiveIntensity={1.3} roughness={0.18} />
        </mesh>
        <mesh position={[0, -0.2, 0.614]} scale={[0.09, 0.018, 0.025]}>
          <sphereGeometry args={[1, 20, 12]} />
          <meshStandardMaterial color="#b8f8ff" emissive="#5bcfff" emissiveIntensity={0.5} />
        </mesh>

        {/* Fones azuis laterais */}
        <mesh position={[-0.78, -0.07, 0.02]}>
          <sphereGeometry args={[0.23, 28, 20]} />
          <meshStandardMaterial color="#0b83bf" metalness={0.28} roughness={0.24} />
        </mesh>
        <mesh position={[-0.79, -0.07, 0.13]} scale={[0.72, 0.72, 0.5]}>
          <sphereGeometry args={[0.2, 24, 18]} />
          <meshStandardMaterial color="#50d9f5" metalness={0.15} roughness={0.22} />
        </mesh>
        <mesh position={[0.78, -0.07, 0.02]}>
          <sphereGeometry args={[0.23, 28, 20]} />
          <meshStandardMaterial color="#0b83bf" metalness={0.28} roughness={0.24} />
        </mesh>
        <mesh position={[0.79, -0.07, 0.13]} scale={[0.72, 0.72, 0.5]}>
          <sphereGeometry args={[0.2, 24, 18]} />
          <meshStandardMaterial color="#50d9f5" metalness={0.15} roughness={0.22} />
        </mesh>

        {/* Gorro de formatura */}
        <RoundedBox args={[1.02, 0.09, 0.78]} radius={0.04} smoothness={2} position={[0, 0.68, 0.02]} rotation={[0.03, 0.28, 0]}>
          <meshStandardMaterial color="#082d68" metalness={0.18} roughness={0.28} />
        </RoundedBox>
        <mesh position={[-0.38, 0.7, 0.23]}>
          <sphereGeometry args={[0.055, 18, 14]} />
          <meshStandardMaterial color="#ffc44e" metalness={0.12} roughness={0.3} />
        </mesh>
        <mesh position={[-0.4, 0.52, 0.26]}>
          <cylinderGeometry args={[0.012, 0.012, 0.32, 8]} />
          <meshStandardMaterial color="#f5bc46" />
        </mesh>
        <mesh position={[-0.4, 0.39, 0.26]}>
          <sphereGeometry args={[0.045, 16, 12]} />
          <meshStandardMaterial color="#f5bc46" />
        </mesh>
      </group>
    </group>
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

  return (
    <div className={`buddy-mascot buddy-mascot--${size} ${className}`.trim()}>
      <button
        className="buddy-mascot__canvas-button"
        type="button"
        disabled={!interactive}
        aria-label={interactive ? "Interagir com o Buddy, tutor de inglês" : "Buddy, tutor de inglês"}
        aria-pressed={interactive ? speechOpen : undefined}
        onClick={() => {
          setSpeechOpen((open) => !open);
          setIsWaving(true);
          window.setTimeout(() => setIsWaving(false), 1500);
        }}
      >
        <Canvas
          frameloop={interactive || size === "large" || mode === "loading" ? "always" : "demand"}
          dpr={[1, 1.5]}
          camera={{ position: [0, 0.04, 4.6], fov: 34 }}
          gl={{ alpha: true, antialias: true, powerPreference: "low-power" }}
          fallback={<img className="buddy-mascot__fallback" src="/buddy-mascot.webp" alt="Buddy, robô tutor de inglês" />}
        >
          <RobotScene mode={mode} isWaving={isWaving} />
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
