/**
 * Static Buddy mascot.
 *
 * The high-quality WebP is generated from scripts/assets/buddy-mascot.webp.base64
 * by the predev/prebuild script. All screens, including loading, share this image.
 */
export type BuddyMood = "idle" | "loading" | "success" | "thinking";

type BuddyMascotProps = {
  size?: "small" | "medium" | "large";
  mode?: BuddyMood;
  interactive?: boolean;
  message?: string;
  className?: string;
};

type BuddyMascot3DProps = BuddyMascotProps;

export function BuddyMascot3D({
  size = "medium",
  className = "",
}: BuddyMascot3DProps) {
  return (
    <div className={`buddy-mascot buddy-mascot--${size} ${className}`.trim()}>
      <img
        className="buddy-mascot__image"
        src="/images/buddy-mascot.webp"
        alt="Buddy, mascote do Buddy Class"
        width={512}
        height={640}
        loading="eager"
        decoding="async"
        draggable={false}
      />
    </div>
  );
}
