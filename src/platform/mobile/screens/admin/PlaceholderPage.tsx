import { pageMetadata } from "../../../../app/navigation";
import type { AdminPage } from "../../../../app/types";
import { EmptyState } from "../../../../components/ui/EmptyState";

export function PlaceholderPage({ page }: { page: AdminPage }) {
  const metadata = pageMetadata[page];
  return (
    <section className="feature-page">
      <div className="page-heading"><div><span className="section-heading__eyebrow">BUDDY CLASS</span><h1>{metadata.title}</h1><p>{metadata.description}</p></div></div>
      <div className="feature-panel feature-panel--empty">
        <EmptyState icon={metadata.icon} title={metadata.emptyTitle} description={metadata.emptyDescription} />
      </div>
    </section>
  );
}
