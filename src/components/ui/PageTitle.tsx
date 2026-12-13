type PageTitleProps = {
  title: string;
  count?: number;
  countLabel?: string;
};

/** Consistent, compact page heading without repetitive breadcrumb copy. */
export function PageTitle({ title, count, countLabel = "registros" }: PageTitleProps) {
  return (
    <header className="page-title">
      <h1>{title}</h1>
      {count !== undefined ? (
        <span className="page-count" aria-label={`${count} ${countLabel}`}>
          {count}
        </span>
      ) : null}
    </header>
  );
}
