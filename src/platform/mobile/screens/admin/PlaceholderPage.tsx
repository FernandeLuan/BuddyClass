import { pageMetadata } from "../../../../app/navigation";
import type { AdminPage } from "../../../../app/types";
import { EmptyState } from "../../../../components/ui/EmptyState";

export function PlaceholderPage({ page }: { page: AdminPage }) {
  const metadata = pageMetadata[page];
  return (
    <section className="feature-page">
      <div className="feature-panel feature-panel--empty">
        <EmptyState icon={metadata.icon} title={metadata.emptyTitle} description={metadata.emptyDescription} />
      </div>
    </section>
  );
}
