import { pageMetadata } from "../../../../app/navigation";
import type { AdminPage } from "../../../../app/types";
import { EmptyState } from "../../../../components/ui/EmptyState";
import { PageTitle } from "../../../../components/ui/PageTitle";

export function PlaceholderPage({ page }: { page: AdminPage }) {
  const metadata = pageMetadata[page];
  return (
    <section className="feature-page">
      <PageTitle title={metadata.title} />
      <div className="feature-panel feature-panel--empty">
        <EmptyState icon={metadata.icon} title={metadata.emptyTitle} description={metadata.emptyDescription} />
      </div>
    </section>
  );
}
