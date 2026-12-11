import React from "react";

const SIBS_BRAND_LOGO = `${import.meta.env.BASE_URL}SiBSLogoNavy.png`;

export function SiBSBrandLogo({
  className = "h-auto w-[180px] max-w-full md:w-[220px]",
}) {
  return (
    <img
      src={SIBS_BRAND_LOGO}
      alt="SiBS — Human Expertise. Technology Forward."
      width={1855}
      height={848}
      className={`block shrink-0 object-contain ${className}`}
    />
  );
}

export function PublicWebsiteNavbar({
  subtitle = "Candidate application",
  statusLabel = "Application in progress",
  mobileStatusLabel = "In progress",
  completionPercentage = null,
}) {
  const hasProgressBar =
    typeof completionPercentage === "number" &&
    Number.isFinite(completionPercentage);

  return (
    <header className="sticky top-0 z-[500] border-b border-sibs-border bg-white text-sibs-navy">
      <div className="mx-auto grid min-h-16 w-full max-w-[1120px] grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-4 py-2.5 sm:px-6 md:grid-cols-[auto_minmax(0,1fr)_auto] md:gap-y-0">
        <div className="contents">
          <a
            href="https://sibscontactcenter.com"
            target="_blank"
            rel="noopener noreferrer"
            className="col-span-2 flex min-h-11 min-w-0 max-w-full items-center justify-self-start rounded-md outline-none transition-opacity hover:opacity-80 focus-visible:ring-2 focus-visible:ring-sibs-navy focus-visible:ring-offset-2 md:col-span-1"
            title="SiBS Contact Center"
          >
            <SiBSBrandLogo />
          </a>

          <div className="min-w-0 md:border-l md:border-slate-200 md:pl-3">
            <p className="font-heading text-sm font-bold leading-none text-sibs-navy sm:text-base">
              Careers
            </p>
            <p className="mt-1 hidden truncate text-xs font-semibold text-sibs-muted sm:block">
              {subtitle}
            </p>
          </div>
        </div>

        <div className="flex min-w-0 items-center justify-self-end gap-2 lg:gap-4">
          <a
            href="https://sibscontactcenter.com/#faq"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden min-h-11 items-center rounded-md px-2 text-xs font-bold text-sibs-navy transition-colors hover:text-sibs-orange focus-visible:ring-2 focus-visible:ring-sibs-navy focus-visible:ring-offset-2 sm:inline-flex"
          >
            Help &amp; FAQ
          </a>
          <span className="inline-flex min-h-9 shrink-0 items-center gap-2 rounded-md border border-sibs-orange/30 bg-sibs-cream-light px-2.5 text-[10px] font-extrabold text-sibs-navy sm:px-3 sm:text-xs">
            <span
              aria-hidden="true"
              className="h-2 w-2 shrink-0 rounded-full bg-sibs-orange"
            />
            <span className="sm:hidden">{mobileStatusLabel || statusLabel}</span>
            <span className="hidden sm:inline">{statusLabel}</span>
          </span>
        </div>
      </div>

      {hasProgressBar ? (
        <div
          className="h-0.5 bg-sibs-surface"
          role="progressbar"
          aria-label="Form completion"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={completionPercentage}
        >
          <div
            className="h-full w-full origin-left bg-sibs-orange transition-transform duration-500 ease-out"
            style={{ transform: `scaleX(${completionPercentage / 100})` }}
          />
        </div>
      ) : null}
    </header>
  );
}

export function PublicCandidateHero({
  leadHighlight,
  titleRest,
  description,
  badges = [],
  testId = "public-candidate-hero",
}) {
  return (
    <section
      data-testid={testId}
      className="relative border-b border-sibs-border bg-white px-4 sm:px-6"
    >
      <div className="mx-auto flex min-h-0 w-full max-w-[980px] items-center py-4 sm:py-5 lg:py-6 2xl:min-h-[220px] 2xl:py-10">
        <div className="max-w-[820px]">
          <h1 className="font-heading text-2xl font-black leading-tight tracking-tight text-sibs-navy sm:text-3xl lg:text-4xl 2xl:text-[3.25rem] 2xl:leading-[1.02]">
            {leadHighlight ? (
              <>
                <span className="relative inline-block">
                  <span
                    aria-hidden="true"
                    className="absolute bottom-[0.14em] -left-1 -right-1 h-[0.35em] bg-sibs-secondary-gold"
                  />
                  <span className="relative">{leadHighlight}</span>
                </span>{" "}
              </>
            ) : null}
            {titleRest}
          </h1>

          {description ? (
            <p className="mt-2 max-w-[760px] text-xs font-medium leading-5 text-sibs-navy sm:mt-2.5 sm:text-sm sm:leading-6 2xl:mt-4 2xl:text-base 2xl:leading-7">
              {description}
            </p>
          ) : null}

          {badges.length > 0 ? (
            <div className="mt-2.5 flex flex-wrap gap-2 2xl:mt-4 2xl:gap-2.5">
              {badges.map(({ icon: Icon, label }) => (
                <span
                  key={label}
                  className="inline-flex min-h-7 items-center gap-1.5 rounded-[10px] border border-sibs-border bg-sibs-surface px-2.5 text-[10px] font-bold text-sibs-navy 2xl:min-h-8 2xl:gap-2 2xl:px-3 2xl:text-[11px]"
                >
                  {Icon ? (
                    <Icon
                      size={13}
                      className="2xl:h-3.5 2xl:w-3.5"
                      aria-hidden="true"
                    />
                  ) : null}
                  {label}
                </span>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}

export function PublicSectionCard({
  icon: Icon,
  title,
  description,
  step,
  totalSteps = 9,
  badgeText = "",
  testId = "public-section-card",
  className = "",
  children,
}) {
  return (
    <section
      data-testid={testId}
      className={`sibs-page-card-in relative min-w-0 overflow-visible rounded-2xl border border-sibs-border bg-white shadow-[0_8px_24px_rgba(4,44,81,0.05)] ${className}`}
    >
      {(title || description || Icon || step || badgeText) && (
        <div className="flex flex-col gap-2.5 border-b border-sibs-border px-4 py-3 sm:flex-row sm:items-start sm:justify-between sm:px-5 sm:py-3.5 2xl:gap-3 2xl:px-6 2xl:py-4">
          <div className="flex min-w-0 items-start gap-2.5 2xl:gap-3">
            {Icon && (
              <div className="flex h-8 w-8 2xl:h-10 2xl:w-10 shrink-0 items-center justify-center rounded-[10px] bg-sibs-cream-light text-sibs-orange">
                <Icon
                  size={16}
                  className="2xl:h-[18px] 2xl:w-[18px]"
                  aria-hidden="true"
                />
              </div>
            )}

            <div className="min-w-0">
              {title ? (
                <h2 className="text-xs font-extrabold uppercase tracking-wide text-sibs-navy 2xl:text-sm">
                  {title}
                </h2>
              ) : null}
              {description ? (
                <p className="mt-0.5 text-[11px] font-semibold leading-4 text-sibs-muted sm:text-xs 2xl:mt-1 2xl:leading-5">
                  {description}
                </p>
              ) : null}
            </div>
          </div>

          {step ? (
            <span className="inline-flex w-fit shrink-0 items-center rounded-full border border-sibs-border bg-sibs-surface px-2.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-sibs-muted 2xl:px-3 2xl:py-1 2xl:text-[10px]">
              Step {step} of {totalSteps}
            </span>
          ) : badgeText ? (
            <span className="inline-flex w-fit shrink-0 items-center rounded-full border border-sibs-border bg-sibs-surface px-2.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-sibs-muted 2xl:px-3 2xl:py-1 2xl:text-[10px]">
              {badgeText}
            </span>
          ) : null}
        </div>
      )}

      <div className="p-4 sm:p-5 2xl:p-6">{children}</div>
    </section>
  );
}

export function PublicWebsiteFooter({ className = "mt-10" } = {}) {
  return (
    <footer className={`shrink-0 border-t border-sibs-border bg-white py-3 text-sibs-navy font-jakarta sm:py-4 ${className}`}>
      <div className="mx-auto flex w-full max-w-[1120px] flex-col items-center justify-between gap-4 px-4 sm:px-6 xl:flex-row xl:gap-6">
        <p className="min-w-0 text-center text-xs leading-relaxed text-sibs-muted xl:flex-1 xl:text-left">
          © {new Date().getFullYear()} SiBS Outsourcing Solutions. All rights
          reserved.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-xs font-bold text-sibs-navy xl:shrink-0 xl:justify-end">
          <a
            href="https://sibscontactcenter.com"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-9 items-center transition hover:text-sibs-orange"
          >
            About Us
          </a>
          <a
            href="https://sibscontactcenter.com/privacy-policy"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-9 items-center transition hover:text-sibs-orange"
          >
            Applicant Privacy
          </a>
          <a
            href="https://sibscontactcenter.com/#faq"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-9 items-center transition hover:text-sibs-orange"
          >
            FAQ &amp; Support
          </a>
        </div>
      </div>
    </footer>
  );
}

export default function PublicCandidateShell({
  skipLabel = "Skip to main content",
  subtitle,
  statusLabel,
  mobileStatusLabel,
  completionPercentage = null,
  hero = null,
  children,
}) {
  return (
    <div className="flex min-h-screen flex-col overflow-x-hidden bg-sibs-primary-3 font-jakarta text-sibs-navy">
      <a
        href="#main-content"
        className="fixed left-4 top-3 z-[1000] -translate-y-20 rounded-[10px] bg-sibs-navy px-4 py-2 text-sm font-bold text-white transition-transform focus:translate-y-0 focus-visible:ring-2 focus-visible:ring-sibs-orange focus-visible:ring-offset-2"
      >
        {skipLabel}
      </a>

      <PublicWebsiteNavbar
        subtitle={subtitle}
        statusLabel={statusLabel}
        mobileStatusLabel={mobileStatusLabel}
        completionPercentage={completionPercentage}
      />

      <main
        id="main-content"
        tabIndex={-1}
        className={hero ? "flex-1" : "flex flex-1 flex-col"}
      >
        {hero ? <PublicCandidateHero {...hero} /> : null}
        {children}
      </main>

      <PublicWebsiteFooter className={hero ? "mt-10" : "mt-0"} />
    </div>
  );
}
