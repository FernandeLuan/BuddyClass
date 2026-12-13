type EmptyStateProps = {
  icon: string;
  title: string;
  description: string;
};

export function EmptyState({ icon, title, description }: EmptyStateProps) {
  return (
    <section className="empty-state" aria-label={title}>
      <span className="empty-state__icon" aria-hidden="true">
        <i className={`fa-solid ${icon}`} />
      </span>
      <h2>{title}</h2>
      <p>{description}</p>
    </section>
  );
}
