type SkeletonProps = {
  className?: string;
};

export function Skeleton({ className = "" }: SkeletonProps) {
  return <span className={`skeleton-block ${className}`.trim()} aria-hidden="true" />;
}

export function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="skeleton-list" aria-label="Carregando lista" aria-busy="true">
      {Array.from({ length: rows }, (_, index) => (
        <article className="skeleton-list__row" key={index}>
          <Skeleton className="skeleton-block--avatar" />
          <div className="skeleton-list__copy">
            <Skeleton className="skeleton-block--line" />
            <Skeleton className="skeleton-block--line skeleton-block--line-short" />
          </div>
          <Skeleton className="skeleton-block--pill" />
        </article>
      ))}
    </div>
  );
}
