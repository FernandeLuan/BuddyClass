type BuddyMascotProps = {
  size?: "small" | "medium" | "large";
  decorative?: boolean;
  alt?: string;
  className?: string;
};

/** Shared, lightweight Buddy artwork used by headers, pages and loading states. */
export function BuddyMascot({
  size = "medium",
  decorative = false,
  alt = "Buddy, mascote do Buddy Class",
  className = "",
}: BuddyMascotProps) {
  return (
    <span className={`buddy-mascot buddy-mascot--${size} ${className}`.trim()}>
      <img
        className="buddy-mascot__image"
        src="/images/buddy-mascot-english-v2.webp"
        alt={decorative ? "" : alt}
        aria-hidden={decorative || undefined}
        width={128}
        height={191}
        loading="eager"
        decoding="async"
        draggable={false}
      />
    </span>
  );
}
