import Header from "@/components/layout/Header";
import { EmptyStatePanel, PageHeaderHero } from "@/components/ui";
import { IdCard } from "lucide-react";

export default function IdCreationTrackerPage() {
  return (
    <div className="sibs-dashboard-shell">
      <div className="shrink-0">
        <Header />
      </div>

      <main className="sibs-dashboard-main-wide">
        <div className="mx-auto w-full max-w-[1700px] space-y-3.5 sm:space-y-4 2xl:space-y-5">
          <div className="sibs-page-header-in">
            <PageHeaderHero
              kicker="Recruitment Pipeline"
              title="ID Creation Tracker"
              description="Monitor employee ID requests, creation, issuance, and distribution."
            />
          </div>

          <section
            aria-label="Employee ID creation records"
            className="sibs-page-card-in sibs-card rounded-2xl border border-sibs-border bg-white font-jakarta shadow-sm"
          >
            <div className="border-b border-sibs-border px-4 py-3 sm:px-5">
              <h2 className="sibs-card-title">
                Employee ID Creation Records
              </h2>
              <p className="sibs-card-subtitle">
                Physical employee identification cards, separate from Kronos account provisioning.
              </p>
            </div>
            <EmptyStatePanel
              icon={IdCard}
              title="ID tracking is not configured yet"
              description="The page is ready for the employee ID tracking workflow. No records are loaded until a verified data source is connected."
            />
          </section>
        </div>
      </main>
    </div>
  );
}
