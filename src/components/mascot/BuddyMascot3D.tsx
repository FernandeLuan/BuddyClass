import { useEffect, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { RoundedBox } from "@react-three/drei";
import { MathUtils, type Group, type Mesh } from "three";

export type BuddyMood =
  | "idle"
  | "loading"
  | "success"
  | "thinking"
  | "incorrect"
  | "encouraging"
  | "celebrating"
  | "listening"
  | "speaking";

type BuddyMascot3DProps = {
  size?: "small" | "medium" | "large";
  mode?: BuddyMood;
  interactive?: boolean;
  message?: string;
  className?: string;
};

const BUDDY_MESSAGES: Record<BuddyMood, string> = {
  idle: "Hello! Vamos aprender inglês juntos?",
  loading: "Só um instante. Estou preparando tudo!",
  success: "Muito bem! Você acertou!",
  thinking: "Vamos pensar juntos. Você consegue!",
  incorrect: "Quase! Vamos tentar de outro jeito?",
  encouraging: "Continue! Você está evoluindo.",
  celebrating: "Incrível! Você conseguiu!",
  listening: "Estou ouvindo. Pode falar!",
  speaking: "Let's practice together!",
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
  const leftArm = useRef<Group>(null);
  const rightArm = useRef<Group>(null);
  const leftEye = useRef<Mesh>(null);
  const rightEye = useRef<Mesh>(null);
  const mouth = useRef<Mesh>(null);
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
    const celebration = mode === "celebrating";
    const success = mode === "success" || celebration;

    if (root.current) {
      const bobSpeed = mode === "loading" ? 3.1 : celebration ? 7 : 1.7;
      const bobAmount = mode === "loading" ? 0.045 : celebration ? 0.025 : 0.018;
      const jump = celebration && !reducedMotion ? Math.abs(Math.sin(time * 7)) * 0.105 : 0;
      const wiggle = mode === "incorrect" && !reducedMotion ? Math.sin(time * 15) * 0.045 : 0;
      const turn = pointer.x * 0.12 + (celebration && !reducedMotion ? Math.sin(time * 3.5) * 0.11 : 0);
      root.current.position.y = reducedMotion ? 0 : Math.sin(time * bobSpeed) * bobAmount + jump;
      root.current.rotation.y = MathUtils.damp(root.current.rotation.y, reducedMotion ? 0 : turn, 4, delta);
      root.current.rotation.z = MathUtils.damp(root.current.rotation.z, reducedMotion ? 0 : wiggle, 9, delta);
    }

    if (head.current) {
      const moodTilt = mode === "thinking" ? -0.11 : mode === "listening" ? 0.1 : mode === "encouraging" ? 0.055 : 0;
      const moodRoll = mode === "thinking" ? 0.13 : mode === "listening" ? -0.09 : 0;
      head.current.rotation.x = MathUtils.damp(
        head.current.rotation.x,
        reducedMotion ? 0 : -pointer.y * 0.055 + moodTilt,
        4,
        delta,
      );
      head.current.rotation.z = MathUtils.damp(
        head.current.rotation.z,
        reducedMotion ? 0 : -pointer.x * 0.025 + moodRoll,
        4,
        delta,
      );
    }

    const blink = !reducedMotion && Math.sin(time * 0.68) > 0.994 ? 0.12 : 1;
    const eyeMood = success ? 0.72 : mode === "thinking" || mode === "listening" ? 0.88 : 1;
    if (leftEye.current) {
      leftEye.current.scale.y = MathUtils.damp(leftEye.current.scale.y, 0.15 * blink * eyeMood, 18, delta);
    }
    if (rightEye.current) {
      rightEye.current.scale.y = MathUtils.damp(rightEye.current.scale.y, 0.15 * blink * eyeMood, 18, delta);
    }

    if (mouth.current) {
      const talking = mode === "speaking" && !reducedMotion;
      const mouthTarget = talking ? 0.8 + Math.abs(Math.sin(time * 10)) * 1.2 : success ? 1.45 : 1;
      mouth.current.scale.y = MathUtils.damp(mouth.current.scale.y, 0.028 * mouthTarget, 12, delta);
      mouth.current.scale.x = MathUtils.damp(mouth.current.scale.x, 0.09 * (success ? 1.25 : 1), 10, delta);
    }

    if (rightArm.current) {
      const armPose =
        mode === "celebrating" ? 2.35 :
        mode === "success" ? 2.05 :
        mode === "encouraging" ? 1.25 :
        mode === "speaking" ? 0.72 : 0;
      const wave = (isWaving || celebration) && !reducedMotion ? Math.sin(time * 10) * 0.28 : 0;
      const loadingGesture = mode === "loading" && !reducedMotion ? Math.sin(time * 4) * 0.12 : 0;
      rightArm.current.rotation.z = MathUtils.damp(
        rightArm.current.rotation.z,
        reducedMotion ? 0 : armPose + wave + loadingGesture,
        8,
        delta,
      );
    }

    if (leftArm.current) {
      const leftPose = celebration ? -2.15 : mode === "success" ? -1.55 : 0;
      leftArm.current.rotation.z = MathUtils.damp(
        leftArm.current.rotation.z,
        reducedMotion ? 0 : leftPose,
        7,
        delta,
      );
    }
  });

  const eyeColor =
    mode === "success" || mode === "celebrating"
      ? "#a9ffdd"
      : mode === "incorrect"
        ? "#ffd28a"
        : "#76efff";

  return (
    <group ref={root} position={[0, -0.1, 0]} scale={0.86}>
      <ambientLight intensity={0.9} />
      <hemisphereLight args={["#f5fbff", "#8bbbd5", 1.05]} />
      <directionalLight position={[3, 4, 5]} intensity={2.1} color="#ffffff" />
      <directionalLight position={[-3, 1, -2]} intensity={1.1} color="#42cfff" />

      {/* Rounded feet and blue boots */}
      <RoundedBox args={[0.31, 0.38, 0.34]} radius={0.12} smoothness={5} position={[-0.24, -0.92, 0]}>
        <meshStandardMaterial color="#eaf5fb" roughness={0.3} />
      </RoundedBox>
      <RoundedBox args={[0.31, 0.38, 0.34]} radius={0.12} smoothness={5} position={[0.24, -0.92, 0]}>
        <meshStandardMaterial color="#eaf5fb" roughness={0.3} />
      </RoundedBox>
      <RoundedBox args={[0.43, 0.22, 0.48]} radius={0.1} smoothness={5} position={[-0.24, -1.14, 0.08]}>
        <meshStandardMaterial color="#087db9" metalness={0.22} roughness={0.25} />
      </RoundedBox>
      <RoundedBox args={[0.43, 0.22, 0.48]} radius={0.1} smoothness={5} position={[0.24, -1.14, 0.08]}>
        <meshStandardMaterial color="#087db9" metalness={0.22} roughness={0.25} />
      </RoundedBox>

      {/* Soft, rounded robot body */}
      <RoundedBox args={[1.02, 0.91, 0.66]} radius={0.25} smoothness={8} position={[0, -0.34, 0]}>
        <meshStandardMaterial color="#f8fcff" metalness={0.08} roughness={0.28} />
      </RoundedBox>
      <RoundedBox args={[0.72, 0.13, 0.045]} radius={0.06} smoothness={5} position={[0, -0.78, 0.345]}>
        <meshStandardMaterial color="#20c7ed" emissive="#079bc9" emissiveIntensity={0.28} />
      </RoundedBox>
      <mesh position={[-0.34, -0.03, 0.34]}>
        <sphereGeometry args={[0.045, 20, 16]} />
        <meshStandardMaterial color="#b8f7ff" emissive="#49d7f4" emissiveIntensity={0.7} />
      </mesh>

      {/* Small Union Jack badge on the chest */}
      <group position={[0.2, -0.28, 0.353]}>
        <RoundedBox args={[0.31, 0.23, 0.025]} radius={0.045} smoothness={5}>
          <meshStandardMaterial color="#ffffff" metalness={0.16} roughness={0.3} />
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

      {/* Left arm and book move together during celebration */}
      <group ref={leftArm} position={[-0.58, -0.37, 0.06]}>
        <RoundedBox args={[0.25, 0.48, 0.24]} radius={0.11} smoothness={6} position={[0, -0.06, 0]}>
          <meshStandardMaterial color="#edf8ff" roughness={0.3} />
        </RoundedBox>
        <mesh position={[-0.015, -0.29, 0.08]}>
          <sphereGeometry args={[0.13, 24, 20]} />
          <meshStandardMaterial color="#16acd8" metalness={0.2} roughness={0.25} />
        </mesh>
        <group position={[-0.2, -0.13, 0.37]} rotation={[0, 0, -0.15]}>
          <RoundedBox args={[0.34, 0.45, 0.12]} radius={0.055} smoothness={5}>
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
      </group>

      {/* Right arm raises, waves and celebrates */}
      <group ref={rightArm} position={[0.58, -0.32, 0.06]}>
        <RoundedBox args={[0.25, 0.48, 0.24]} radius={0.11} smoothness={6} position={[0.05, -0.06, 0]} rotation={[0, 0, -0.3]}>
          <meshStandardMaterial color="#edf8ff" roughness={0.3} />
        </RoundedBox>
        <mesh position={[0.12, -0.28, 0.09]}>
          <sphereGeometry args={[0.14, 24, 20]} />
          <meshStandardMaterial color="#16acd8" metalness={0.2} roughness={0.25} />
        </mesh>
      </group>

      {/* Head shell, visor and expressive face */}
      <group ref={head} position={[0, 0.69, 0]}>
        <RoundedBox args={[1.52, 1.2, 0.78]} radius={0.3} smoothness={10}>
          <meshStandardMaterial color="#f9fcff" metalness={0.1} roughness={0.24} />
        </RoundedBox>
        <RoundedBox args={[1.29, 0.69, 0.14]} radius={0.23} smoothness={10} position={[0, -0.035, 0.49]}>
          <meshStandardMaterial color="#087db9" metalness={0.24} roughness={0.24} />
        </RoundedBox>
        <RoundedBox args={[1.19, 0.59, 0.09]} radius={0.19} smoothness={10} position={[0, -0.035, 0.59]}>
          <meshStandardMaterial color="#071a34" metalness={0.3} roughness={0.19} />
        </RoundedBox>

        <mesh ref={leftEye} position={[-0.28, 0.015, 0.655]} scale={[0.13, 0.15, 0.045]}>
          <sphereGeometry args={[1, 32, 24]} />
          <meshStandardMaterial color={eyeColor} emissive={eyeColor} emissiveIntensity={1.45} roughness={0.16} />
        </mesh>
        <mesh ref={rightEye} position={[0.28, 0.015, 0.655]} scale={[0.13, 0.15, 0.045]}>
          <sphereGeometry args={[1, 32, 24]} />
          <meshStandardMaterial color={eyeColor} emissive={eyeColor} emissiveIntensity={1.45} roughness={0.16} />
        </mesh>
        <mesh position={[-0.31, 0.08, 0.695]} scale={[0.035, 0.035, 0.012]}>
          <sphereGeometry args={[1, 16, 12]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
        <mesh position={[0.25, 0.08, 0.695]} scale={[0.035, 0.035, 0.012]}>
          <sphereGeometry args={[1, 16, 12]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
        <mesh ref={mouth} position={[0, -0.22, 0.665]} scale={[0.09, 0.028, 0.025]}>
          <sphereGeometry args={[1, 24, 18]} />
          <meshStandardMaterial color="#a7f7ff" emissive="#3ecff0" emissiveIntensity={0.65} />
        </mesh>

        {/* Headphones stay at the sides, clear of the face */}
        <mesh position={[0, 0.12, -0.12]}>
          <torusGeometry args={[0.79, 0.065, 12, 48, Math.PI]} />
          <meshStandardMaterial color="#087eb9" metalness={0.34} roughness={0.24} />
        </mesh>
        <mesh position={[-0.79, -0.06, 0.02]}>
          <sphereGeometry args={[0.26, 32, 24]} />
          <meshStandardMaterial color="#087db9" metalness={0.3} roughness={0.24} />
        </mesh>
        <mesh position={[-0.79, -0.06, 0.18]} scale={[0.76, 0.76, 0.5]}>
          <sphereGeometry args={[0.22, 28, 20]} />
          <meshStandardMaterial color="#42d5f1" metalness={0.2} roughness={0.22} />
        </mesh>
        <mesh position={[0.79, -0.06, 0.02]}>
          <sphereGeometry args={[0.26, 32, 24]} />
          <meshStandardMaterial color="#087db9" metalness={0.3} roughness={0.24} />
        </mesh>
        <mesh position={[0.79, -0.06, 0.18]} scale={[0.76, 0.76, 0.5]}>
          <sphereGeometry args={[0.22, 28, 20]} />
          <meshStandardMaterial color="#42d5f1" metalness={0.2} roughness={0.22} />
        </mesh>

        {/* Centered graduation cap with one short tassel on the right */}
        <RoundedBox args={[1.55, 0.12, 0.98]} radius={0.065} smoothness={6} position={[0, 0.69, 0.01]} rotation={[0.02, 0.1, 0]}>
          <meshStandardMaterial color="#082d68" metalness={0.18} roughness={0.28} />
        </RoundedBox>
        <RoundedBox args={[0.94, 0.25, 0.82]} radius={0.14} smoothness={7} position={[0, 0.53, -0.02]}>
          <meshStandardMaterial color="#103f7b" roughness={0.28} />
        </RoundedBox>
        <mesh position={[0.59, 0.62, 0.32]}>
          <sphereGeometry args={[0.06, 20, 16]} />
          <meshStandardMaterial color="#28c9eb" metalness={0.25} roughness={0.26} />
        </mesh>
        <mesh position={[0.62, 0.42, 0.34]} rotation={[0, 0, -0.08]}>
          <cylinderGeometry args={[0.018, 0.018, 0.22, 12]} />
          <meshStandardMaterial color="#26c6eb" metalness={0.2} roughness={0.26} />
        </mesh>
        <mesh position={[0.62, 0.29, 0.34]}>
          <sphereGeometry args={[0.045, 20, 16]} />
          <meshStandardMaterial color="#26c6eb" />
        </mesh>
      </group>
    </group>
  );
}

function BuddyFallback({ mode }: { mode: BuddyMood }) {
  return (
    <div className={"buddy-fallback buddy-fallback--" + mode} role="img" aria-label="Buddy, robô tutor de inglês">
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
  message,
  className = "",
}: BuddyMascot3DProps) {
  const [speechOpen, setSpeechOpen] = useState(false);
  const [isWaving, setIsWaving] = useState(false);

  useEffect(() => {
    if (!isWaving) return;
    const timeout = window.setTimeout(() => setIsWaving(false), 1500);
    return () => window.clearTimeout(timeout);
  }, [isWaving]);

  function interact() {
    if (!interactive) return;
    setSpeechOpen((open) => !open);
    setIsWaving(true);
  }

  const trimmedMessage = message?.trim();
  const showMessage = Boolean(trimmedMessage) || (interactive && speechOpen);

  return (
    <div
      className={"buddy-mascot buddy-mascot--" + size + " " + className}
      data-mood={mode}
    >
      <button
        className="buddy-mascot__canvas-button"
        type="button"
        disabled={!interactive}
        aria-label={interactive ? "Interagir com o Buddy, tutor de inglês" : "Buddy, tutor de inglês"}
        aria-pressed={interactive ? speechOpen : undefined}
        onClick={interact}
      >
        <Canvas
          frameloop={interactive || size === "large" || mode !== "idle" ? "always" : "demand"}
          dpr={[1, 1.5]}
          camera={{ position: [0, 0.24, 5.1], fov: 36 }}
          gl={{ alpha: true, antialias: true, powerPreference: "low-power" }}
          fallback={<BuddyFallback mode={mode} />}
        >
          <BuddyModel mode={mode} isWaving={isWaving} />
        </Canvas>
      </button>
      {showMessage ? (
        <span className="buddy-mascot__speech" role="status" aria-live="polite">
          {trimmedMessage || BUDDY_MESSAGES[mode]}
        </span>
      ) : null}
    </div>
  );
}
