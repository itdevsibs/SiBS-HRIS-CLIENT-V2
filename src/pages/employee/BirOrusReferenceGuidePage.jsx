import { Link } from "react-router-dom";
import {
  BookOpen, ClipboardCheck, ExternalLink, FileCheck2, FolderLock,
  KeyRound, Link2, ListChecks, LockKeyhole, ShieldCheck,
} from "lucide-react";
import Header from "@/components/layout/Header";
import { PageHeaderHero } from "@/components/ui";

const ORUS_PORTAL = "https://orus.bir.gov.ph/";
const BIR_ORUS_INFO = "https://www.bir.gov.ph/eservices/orus";

const referenceSteps = [
  {
    heading: "Verify the authorized user and transaction",
    description: "Confirm the employee or company transaction and the HR personnel authorized to process it. Retrieve account access only from the approved company password manager.",
  },
  {
    heading: "Open the official BIR ORUS portal",
    description: "Use the verified bir.gov.ph domain. Check the address before entering taxpayer or company information; do not use look-alike websites.",
  },
  {
    heading: "Select the applicable registration or update service",
    description: "Follow the current BIR instructions for the specific taxpayer category and transaction. The options and documentary requirements depend on the request.",
  },
  {
    heading: "Review the official transaction result",
    description: "Confirm submission or approval directly through the BIR portal or official notice. Do not treat an HRIS follow-up status as proof that BIR has approved the request.",
  },
  {
    heading: "Update the employee's statutory follow-up",
    description: "Open Statutory Backlogs, select the employee, and update the BIR ORUS follow-up status, submission date, next follow-up date, and non-sensitive remarks.",
  },
];

function ReferenceSection({ icon: Icon, title, subtitle, children }) {
  return (
    <section className="sibs-card rounded-2xl border border-sibs-border bg-white p-4 sm:p-5">
      <div className="mb-4 flex items-start gap-3 border-b border-sibs-border pb-4">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-sibs-primary-2">
          <Icon size={18} aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <h2 className="text-sm font-extrabold text-sibs-navy sm:text-base">{title}</h2>
          {subtitle ? <p className="mt-1 text-xs text-sibs-muted sm:text-sm">{subtitle}</p> : null}
        </div>
      </div>
      {children}
    </section>
  );
}

export default function BirOrusReferenceGuidePage() {
  return (
    <div className="sibs-dashboard-shell">
      <div className="shrink-0"><Header /></div>
      <main className="sibs-dashboard-main-wide">
        <div className="mx-auto flex min-h-full w-full max-w-[1600px] flex-col gap-5 sm:gap-6">
        <PageHeaderHero
          kicker="Workspaces / Employee Records"
          title="BIR ORUS Reference Guide"
          description="Official portal access, reference instructions, and the company follow-up workflow."
          actions={
            <Link
              to="/employee-records/statutory-backlogs"
              className="sibs-btn-secondary inline-flex items-center gap-2"
            >
              <ListChecks size={16} aria-hidden="true" />
              Statutory Backlogs
            </Link>
          }
        />

        <div className="grid gap-4 md:grid-cols-2">
          <a
            href={ORUS_PORTAL}
            target="_blank"
            rel="noopener noreferrer"
            className="sibs-card flex items-center gap-3 rounded-2xl border border-sibs-border bg-white p-4 text-left transition hover:border-sibs-orange focus-visible:outline-2 focus-visible:outline-sibs-orange sm:p-5"
          >
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-sibs-orange">
              <ExternalLink size={21} aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="font-extrabold text-sibs-navy">Open Official BIR ORUS</h2>
              <p className="mt-1 break-all text-xs text-sibs-muted">orus.bir.gov.ph</p>
            </div>
            <ExternalLink size={16} className="shrink-0 text-sibs-muted" aria-hidden="true" />
          </a>

          <a
            href={BIR_ORUS_INFO}
            target="_blank"
            rel="noopener noreferrer"
            className="sibs-card flex items-center gap-3 rounded-2xl border border-sibs-border bg-white p-4 text-left transition hover:border-sibs-orange focus-visible:outline-2 focus-visible:outline-sibs-orange sm:p-5"
          >
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-sibs-primary-2">
              <BookOpen size={21} aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="font-extrabold text-sibs-navy">Official BIR Service Information</h2>
              <p className="mt-1 text-xs text-sibs-muted">Review services, requirements, and updated BIR guidance.</p>
            </div>
            <ExternalLink size={16} className="shrink-0 text-sibs-muted" aria-hidden="true" />
          </a>
        </div>

        <ReferenceSection
          icon={ClipboardCheck}
          title="ORUS Registration & Update Workflow"
          subtitle="General guidance for authorized company users; follow the current BIR instructions for each transaction."
        >
          <ol className="space-y-3">
            {referenceSteps.map((step, index) => (
              <li key={step.heading} className="flex items-start gap-3 rounded-xl border border-sibs-border bg-slate-50/60 p-3.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sibs-navy text-xs font-extrabold text-white">
                  {index + 1}
                </span>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-sibs-navy">{step.heading}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-sibs-muted sm:text-sm">{step.description}</p>
                </div>
              </li>
            ))}
          </ol>
        </ReferenceSection>

        <div className="grid gap-4 lg:grid-cols-2">
          <ReferenceSection
            icon={LockKeyhole}
            title="Account Access & Credentials"
            subtitle="Protect company ORUS login details."
          >
            <div className="space-y-3 text-sm leading-relaxed text-sibs-muted">
              <p>Retrieve company ORUS credentials only through the approved password manager and authorized HR access procedures.</p>
              <p>Do not copy passwords, recovery codes, or one-time verification codes into employee records, tracker remarks, downloadable reports, or this guide.</p>
              <p className="flex items-start gap-2 rounded-xl border border-sibs-border bg-slate-50 p-3 text-sibs-navy">
                <KeyRound size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
                The original company Word reference, including any credentials it may contain, has not been imported.
              </p>
            </div>
          </ReferenceSection>

          <ReferenceSection
            icon={FileCheck2}
            title="Related HRIS Records"
            subtitle="Keep tracking and documents in their existing modules."
          >
            <div className="flex flex-col gap-3">
              <Link to="/employee-records/statutory-backlogs" className="flex items-center gap-3 rounded-xl border border-sibs-border p-3 hover:border-sibs-orange focus-visible:outline-2 focus-visible:outline-sibs-orange">
                <ListChecks size={19} className="shrink-0 text-sibs-primary-2" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold text-sibs-navy">Statutory Backlogs</span>
                  <span className="block text-xs text-sibs-muted">BIR / TIN, PHIC, SSS, Pag-IBIG and ORUS follow-ups</span>
                </span>
                <Link2 size={15} className="text-sibs-muted" aria-hidden="true"/>
              </Link>
              <Link to="/employee-records/bir-2316" className="flex items-center gap-3 rounded-xl border border-sibs-border p-3 hover:border-sibs-orange focus-visible:outline-2 focus-visible:outline-sibs-orange">
                <FolderLock size={19} className="shrink-0 text-sibs-primary-2" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold text-sibs-navy">BIR 2316 Folder</span>
                  <span className="block text-xs text-sibs-muted">Annual employee BIR Form 2316 documents</span>
                </span>
                <Link2 size={15} className="text-sibs-muted" aria-hidden="true" />
              </Link>
            </div>
          </ReferenceSection>
        </div>

        <p className="flex items-start gap-2 text-xs leading-relaxed text-sibs-muted">
          <ShieldCheck size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
          BIR ORUS is an external government service. SiBS HRIS tracks internal follow-up only; it does not authenticate to ORUS, submit registrations, or verify approvals automatically.
        </p>
        </div>
      </main>
    </div>
  );
}
