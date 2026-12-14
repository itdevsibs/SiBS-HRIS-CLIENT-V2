import Header from "@/components/layout/Header";
import PageHeaderHero from "@/components/ui/PageHeaderHero";
import StatusFilterTabs from "@/components/ui/StatusFilterTabs";

export function InsightsPanelHeader({ title, note, className = "insights-report-header p-4 sm:p-5 2xl:p-6" }) {
  return (
    <div className={`border-b border-sibs-border ${className}`}>
      <h2 className="sibs-card-title text-[15px] 2xl:text-[17px]">{title}</h2>
      {note && <p className="sibs-card-subtitle text-[12px] 2xl:text-[13px]">{note}</p>}
    </div>
  );
}

export function InsightsShell({
  title,
  description,
  actions,
  tabs,
  activeTab,
  onTabChange,
  workspaceClassName = "insights-workspace gap-5 sm:gap-6",
  children,
}) {
  return (
    <div className="sibs-dashboard-shell">
      <div className="shrink-0">
        <Header />
      </div>
      <main className="sibs-dashboard-main-wide insights-main">
        <div className={`mx-auto flex w-full max-w-[1600px] flex-col ${workspaceClassName}`}>
          <div className="insights-hero shrink-0">
            <PageHeaderHero
              kicker="Insights View"
              title={title}
              description={description}
              actions={actions}
            />
          </div>
          <section
            className="sibs-card sibs-page-card-in min-w-0 overflow-hidden font-jakarta insights-tabs shrink-0"
            style={{ animationDelay: "60ms", animationFillMode: "both" }}
          >
            <StatusFilterTabs
              tabs={tabs}
              activeValue={activeTab}
              onChange={onTabChange}
              layoutId="insightsSectionIndicator"
            />
          </section>
          {children}
        </div>
      </main>
    </div>
  );
}
