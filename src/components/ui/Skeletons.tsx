type SkeletonProps = {
  className?: string;
};

export function Skeleton({ className = "" }: SkeletonProps) {
  return <span className={`skeleton-block ${className}`.trim()} aria-hidden="true" />;
}

export function DashboardSkeleton() {
  return (
    <div className="skeleton-dashboard" aria-label="Carregando painel" aria-busy="true">
      <div className="skeleton-dashboard__metrics">
        {Array.from({ length: 3 }, (_, index) => (
          <article className="skeleton-card skeleton-card--metric" key={index}>
            <Skeleton className="skeleton-block--icon" />
            <Skeleton className="skeleton-block--value" />
            <Skeleton className="skeleton-block--label" />
          </article>
        ))}
      </div>
      <article className="skeleton-card">
        <Skeleton className="skeleton-block--title" />
        <Skeleton className="skeleton-block--row" />
        <Skeleton className="skeleton-block--row" />
        <Skeleton className="skeleton-block--row" />
      </article>
    </div>
  );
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

export function FormSkeleton() {
  return (
    <div className="skeleton-form" aria-label="Carregando formulário" aria-busy="true">
      <Skeleton className="skeleton-block--title" />
      {Array.from({ length: 4 }, (_, index) => (
        <div className="skeleton-form__field" key={index}>
          <Skeleton className="skeleton-block--label" />
          <Skeleton className="skeleton-block--input" />
        </div>
      ))}
    </div>
  );
}
