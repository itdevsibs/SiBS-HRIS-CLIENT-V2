import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Check,
  ClipboardCheck,
  Copy,
  ExternalLink,
  FileText,
  KeyRound,
  LockKeyhole,
  Mail,
  RefreshCw,
  ShieldCheck,
  UserRound,
  ListChecks,
} from "lucide-react";
import Header from "@/components/layout/Header";
import { MetricCard, MetricGrid, PageHeaderHero, SelectDropdown } from "@/components/ui";

const LABEL_CLASS = "sibs-text-micro font-extrabold tracking-normal text-sibs-navy";

const TEMPLATE_TYPES = [
  {
    value: "issuance",
    name: "Account Issuance Notice",
    description: "Notify a Team Leader that an employee's HRIS access can be coordinated.",
  },
  {
    value: "acknowledgement",
    name: "Credential Request Acknowledgement",
    description: "Acknowledge an employee access request and explain the next steps.",
  },
  {
    value: "recovery",
    name: "Account Recovery / Reset",
    description: "Give secure guidance when an employee cannot access HRIS.",
  },
  {
    value: "followup",
    name: "Team Leader Follow-up",
    description: "Request confirmation that an employee can access HRIS.",
  },
];

const STEPS = [
  {
    title: "Receive and verify the request",
    description: "Confirm the employee's identity, SiBS ID, assigned Team Leader, department/account, and the requested action.",
  },
  {
    title: "Check existing account and NHO access",
    description: "Verify whether the employee already has an HRIS account or temporary access through Employee Onboarding. Avoid creating duplicate accounts.",
  },
  {
    title: "Coordinate authorized issuance or reset",
    description: "Use the existing HRIS/IT authorization process. This page does not generate passwords, reset links, or accounts.",
  },
  {
    title: "Prepare the standard Team Leader email",
    description: "Fill in the employee details, select the appropriate template, and review its subject and message before drafting.",
  },
  {
    title: "Deliver securely and obtain confirmation",
    description: "Provide any password, one-time code, or reset token only through an approved secure channel. Confirm access through your established workflow.",
  },
];

const EMPTY_FIELDS = {
  teamLeaderName: "",
  teamLeaderEmail: "",
  employeeName: "",
  sibsId: "",
  departmentAccount: "",
  username: "",
  portalUrl: "",
  reference: "",
};

const INPUT_FIELDS = [
  { key: "teamLeaderName", label: "Team Leader Name", placeholder: "Enter Team Leader name" },
  { key: "teamLeaderEmail", label: "Team Leader Email", placeholder: "name@company.com", type: "email" },
  { key: "employeeName", label: "Employee Name", placeholder: "Enter employee full name" },
  { key: "sibsId", label: "SiBS ID", placeholder: "Enter employee SiBS ID" },
  { key: "departmentAccount", label: "Department / Account", placeholder: "Enter department and account" },
  { key: "username", label: "HRIS Username / Login ID", placeholder: "Optional account login ID" },
  { key: "portalUrl", label: "Approved HRIS Login URL", placeholder: "Enter the verified HRIS login URL", type: "url" },
  { key: "reference", label: "Request / Ticket Reference", placeholder: "Optional request reference" },
];

const safeLine = (value) => String(value ?? "").replace(/[\r\n\t]+/g, " ").trim().slice(0, 240);
const filled = (value, placeholder) => safeLine(value) || `[${placeholder}]`;

function createEmailDraft(kind, values) {
  const tl = filled(values.teamLeaderName, "Team Leader name");
  const employee = filled(values.employeeName, "Employee name");
  const sibsId = filled(values.sibsId, "SiBS ID");
  const assignment = filled(values.departmentAccount, "Department / Account");
  const username = filled(values.username, "HRIS username");
  const url = filled(values.portalUrl, "Approved HRIS login URL");
  const reference = safeLine(values.reference);
  const subjectSuffix = `${employee} (SiBS ID: ${sibsId})`;
  const ref = reference ? `\nReference: ${reference}` : "";
  const footer = "\n\nThank you,\nHuman Resources Department\nSiBS";

  if (kind === "acknowledgement") {
    return {
      subject: `SiBS HRIS Credential Request Received - ${subjectSuffix}`,
      body: `Dear ${tl},\n\nWe acknowledge the request for HRIS access concerning the following employee:\n\nEmployee: ${employee}\nSiBS ID: ${sibsId}\nDepartment / Account: ${assignment}${ref}\n\nWe will verify the employee's account status and coordinate with the authorized HRIS/IT personnel as needed. We will provide a separate update once the appropriate access or recovery procedure is confirmed.\n\nFor security, please do not send passwords, one-time codes, or recovery tokens in email.${footer}`,
    };
  }

  if (kind === "recovery") {
    return {
      subject: `SiBS HRIS Login Assistance - ${subjectSuffix}`,
      body: `Dear ${tl},\n\nRegarding the employee's HRIS access concern:\n\nEmployee: ${employee}\nSiBS ID: ${sibsId}\nDepartment / Account: ${assignment}\nApproved HRIS Login URL: ${url}${ref}\n\nPlease confirm the employee's account and coordinate the authorized reset or recovery process with HRIS/IT Support. Any reset link, temporary password, or one-time code must be delivered only through the approved secure channel.\n\nKindly advise us once the employee has successfully regained access.${footer}`,
    };
  }

  if (kind === "followup") {
    return {
      subject: `Follow-up: SiBS HRIS Access Confirmation - ${subjectSuffix}`,
      body: `Dear ${tl},\n\nWe are following up on the HRIS access coordination for:\n\nEmployee: ${employee}\nSiBS ID: ${sibsId}\nDepartment / Account: ${assignment}${ref}\n\nKindly confirm whether the employee can successfully sign in to SiBS HRIS. If access is still unsuccessful, please describe the issue without sharing passwords, one-time codes, or recovery tokens so we can coordinate the next action with authorized HRIS/IT personnel.${footer}`,
    };
  }

  return {
    subject: `SiBS HRIS Access Coordination - ${subjectSuffix}`,
    body: `Dear ${tl},\n\nPlease coordinate the HRIS account access for the following employee after the authorized account issuance has been verified:\n\nEmployee: ${employee}\nSiBS ID: ${sibsId}\nDepartment / Account: ${assignment}\nHRIS Username / Login ID: ${username}\nApproved HRIS Login URL: ${url}${ref}\n\nAny initial password, temporary credential, one-time code, or reset link must be delivered to the employee through the company-approved secure channel, not included in this email.\n\nPlease assist the employee with the initial sign-in and confirm once access is successful. Refer any account issues to authorized HRIS/IT personnel.${footer}`,
  };
}

function SectionHeading({ icon: Icon, title, subtitle }) {
  return (
    <div className="mb-4 flex items-start gap-3 border-b border-sibs-border pb-4">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sibs-surface text-sibs-navy">
        <Icon size={18} aria-hidden="true" />
      </div>
      <div className="min-w-0">
        <h2 className="font-heading text-sm font-bold tracking-tight text-sibs-navy 2xl:text-base">{title}</h2>
        {subtitle ? <p className="mt-1 sibs-text-xs leading-relaxed text-sibs-muted">{subtitle}</p> : null}
      </div>
    </div>
  );
}

export default function HrisCredentialsFormatPage() {
  const [template, setTemplate] = useState("issuance");
  const [fields, setFields] = useState(EMPTY_FIELDS);
  const [copyMessage, setCopyMessage] = useState("");
  const draft = useMemo(() => createEmailDraft(template, fields), [template, fields]);
  const recipient = safeLine(fields.teamLeaderEmail);
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient);
  const readyForMail = validEmail && Boolean(safeLine(fields.employeeName)) && Boolean(safeLine(fields.sibsId));
  const mailto = readyForMail
    ? `mailto:${encodeURIComponent(recipient)}?subject=${encodeURIComponent(draft.subject)}&body=${encodeURIComponent(draft.body)}`
    : undefined;

  const setField = (key, value) => {
    setFields((current) => ({ ...current, [key]: value }));
    setCopyMessage("");
  };

  const copyText = async (value, description) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopyMessage(`${description} copied. Review before sharing.`);
    } catch {
      setCopyMessage("Clipboard unavailable. Please select and copy the text from the preview.");
    }
  };

  return (
    <div className="sibs-dashboard-shell">
      <div className="shrink-0"><Header /></div>
      <main className="sibs-dashboard-main-wide">
        <div className="mx-auto flex min-h-full w-full max-w-[1600px] flex-col gap-5 pb-6 sm:gap-6">
          <PageHeaderHero
            kicker="Workspaces / Employee Records"
            title="HRIS Credentials (Format)"
            description="Standard email templates and guidance for HRIS account requests and Team Leader coordination."
            actions={
              <Link
                to="/recruitment/onboarding"
                className="sibs-btn-secondary inline-flex items-center gap-2"
              >
                <UserRound size={16} aria-hidden="true" />
                Employee Onboarding
              </Link>
            }
          />

          <MetricGrid columns={3} className="w-full">
            <MetricCard
              label="Email Formats"
              value="4"
              description="Ready-to-edit HR and Team Leader communications"
              icon={Mail}
              tone="navy"
            />
            <MetricCard
              label="Request Workflow"
              value="5 Steps"
              description="From identity verification through access confirmation"
              icon={ListChecks}
              tone="navy"
            />
            <MetricCard
              label="Secure Handling"
              value="Protected"
              description="Passwords, OTPs, and reset tokens are never stored here"
              icon={ShieldCheck}
              tone="emerald"
            />
          </MetricGrid>
          <div className="grid min-w-0 items-stretch gap-4 xl:grid-cols-2">
            <section className="sibs-page-card-in sibs-card flex h-full min-w-0 flex-col rounded-2xl border border-sibs-border bg-white p-4 shadow-xs sm:p-5">
              <SectionHeading icon={FileText} title="Prepare a Team Leader Email" subtitle="Choose a format, enter the details, and review before sharing." />
              <div className="flex flex-1 flex-col gap-4">
                <div>
                  <SelectDropdown
                    label="Email Template"
                    labelClassName={LABEL_CLASS}
                    className="sibs-employee-directory-filter"
                    value={template}
                    options={TEMPLATE_TYPES.map((item) => ({ value: item.value, label: item.name }))}
                    onChange={(value) => { setTemplate(value); setCopyMessage(""); }}
                    clearable={false}
                    searchable={false}
                  />
                  <p className="mt-2 sibs-text-xs leading-relaxed text-sibs-muted">
                    {TEMPLATE_TYPES.find((item) => item.value === template)?.description}
                  </p>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  {INPUT_FIELDS.map((field) => (
                    <div key={field.key} className={field.key === "portalUrl" || field.key === "departmentAccount" ? "sm:col-span-2" : ""}>
                      <label htmlFor={`hris-credentials-${field.key}`} className={`mb-1.5 block ${LABEL_CLASS}`}>{field.label}</label>
                      <input
                        id={`hris-credentials-${field.key}`}
                        type={field.key === "teamLeaderEmail" ? "text" : field.type || "text"}
                        inputMode={field.key === "teamLeaderEmail" ? "email" : undefined}
                        autoComplete={field.key === "teamLeaderEmail" ? "one-time-code" : "off"}
                        name={`hris-draft-${field.key}-manual-entry`}
                        autoCapitalize="off"
                        autoCorrect="off"
                        spellCheck={false}
                        data-lpignore="true"
                        data-1p-ignore="true"
                        maxLength={240}
                        value={fields[field.key]}
                        onChange={(event) => setField(field.key, event.target.value)}
                        placeholder={field.placeholder}
                        className="sibs-dashboard-input h-10 w-full min-w-0 rounded-[10px] px-3 text-sm"
                      />
                    </div>
                  ))}
                </div>

                <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 sibs-text-xs leading-relaxed text-amber-900">
                  <LockKeyhole size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
                  Do not enter employee passwords, temporary passwords, OTPs, reset tokens, or recovery codes in any field. This page does not save requests or issue credentials.
                </div>

                <div className="mt-auto flex flex-wrap justify-end gap-2 pt-3">
                  <button type="button" onClick={() => { setFields({ ...EMPTY_FIELDS }); setCopyMessage(""); }} className="sibs-btn-secondary inline-flex items-center gap-2">
                    <RefreshCw size={15} aria-hidden="true" />
                    Clear Fields
                  </button>
                </div>
              </div>
            </section>

            <section className="sibs-page-card-in sibs-card flex h-full min-w-0 flex-col rounded-2xl border border-sibs-border bg-white p-4 shadow-xs sm:p-5">
              <SectionHeading icon={Mail} title="Email Preview" subtitle="Only a draft is prepared; no email is sent or logged automatically." />
              <div className="flex min-h-0 flex-1 flex-col gap-3">
                <div className="rounded-xl border border-sibs-border bg-sibs-surface px-3 py-3">
                  <p className="mb-1 text-xs font-semibold text-sibs-muted">To</p>
                  <p className="break-words text-sm font-semibold text-sibs-navy">{recipient || "[Team Leader email]"}</p>
                </div>
                <div className="rounded-xl border border-sibs-border bg-sibs-surface px-3 py-3">
                  <p className="mb-1 text-xs font-semibold text-sibs-muted">Subject</p>
                  <p className="break-words text-sm font-semibold text-sibs-navy">{draft.subject}</p>
                </div>
                <div className="flex min-h-[300px] flex-1 flex-col rounded-xl border border-sibs-border bg-sibs-surface p-3">
                  <p className="mb-2 text-xs font-semibold text-sibs-muted">Message</p>
                  <textarea
                    readOnly
                    aria-label="Email message preview"
                    value={draft.body}
                    rows={12}
                    className="sibs-dashboard-input min-h-[260px] w-full flex-1 resize-none rounded-[10px] bg-white p-3 font-jakarta text-sm leading-relaxed text-sibs-navy"
                  />
                </div>

                {!readyForMail && (
                  <p className="text-xs text-sibs-muted">
                    To open a draft in your email application, enter a valid Team Leader email, Employee Name, and SiBS ID.
                  </p>
                )}
                <p role="status" aria-live="polite" className="min-h-4 text-xs font-semibold text-sibs-primary-2">{copyMessage}</p>
                <div className="mt-auto flex flex-wrap items-center gap-2 pt-3">
                  <button type="button" onClick={() => copyText(draft.subject, "Subject")} className="sibs-btn-secondary inline-flex items-center gap-2">
                    <Copy size={15} aria-hidden="true" />
                    Copy Subject
                  </button>
                  <button type="button" onClick={() => copyText(`Subject: ${draft.subject}\nTo: ${recipient || "[Team Leader email]"}\n\n${draft.body}`, "Email draft")} className="sibs-btn-secondary inline-flex items-center gap-2">
                    <Copy size={15} aria-hidden="true" />
                    Copy Email
                  </button>
                  {mailto ? (
                    <a className="sibs-btn-primary inline-flex items-center gap-2" href={mailto}>
                      <ExternalLink size={15} aria-hidden="true" />
                      Open Email Draft
                    </a>
                  ) : (
                    <button type="button" disabled className="sibs-btn-primary inline-flex cursor-not-allowed items-center gap-2 opacity-50">
                      <ExternalLink size={15} aria-hidden="true" />
                      Open Email Draft
                    </button>
                  )}
                </div>
              </div>
            </section>
          </div>

          <section className="sibs-page-card-in sibs-card min-w-0 rounded-2xl border border-sibs-border bg-white p-4 shadow-xs sm:p-5">
            <SectionHeading icon={ClipboardCheck} title="HRIS Credential Request & Issuance Workflow" subtitle="Reference steps for authorized HR personnel and Team Leaders." />
            <ol className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {STEPS.map((step, index) => (
                <li key={step.title} className="flex min-w-0 gap-3 rounded-xl border border-sibs-border bg-sibs-surface/70 p-3.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sibs-navy text-xs font-extrabold text-white">{index + 1}</span>
                  <div>
                    <h3 className="text-sm font-bold text-sibs-navy">{step.title}</h3>
                    <p className="mt-1 sibs-text-xs leading-relaxed text-sibs-muted">{step.description}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <div className="grid min-w-0 gap-4 lg:grid-cols-2">
            <section className="sibs-page-card-in sibs-card min-w-0 rounded-2xl border border-sibs-border bg-white p-4 shadow-xs sm:p-5">
              <SectionHeading icon={KeyRound} title="Related HRIS Processes" subtitle="Reuse existing modules rather than duplicating accounts." />
              <div className="space-y-3">
                <Link to="/recruitment/onboarding" className="flex items-center justify-between gap-3 rounded-xl border border-sibs-border p-3 text-sm font-bold text-sibs-navy transition hover:border-sibs-orange">
                  Employee Onboarding / NHO Access
                  <ExternalLink size={16} className="text-sibs-muted" aria-hidden="true" />
                </Link>
                <Link to="/helpdesk/it-support" className="flex items-center justify-between gap-3 rounded-xl border border-sibs-border p-3 text-sm font-bold text-sibs-navy transition hover:border-sibs-orange">
                  IT Support / Login Assistance
                  <ExternalLink size={16} className="text-sibs-muted" aria-hidden="true" />
                </Link>
              </div>
            </section>

            <section className="sibs-page-card-in sibs-card min-w-0 rounded-2xl border border-sibs-border bg-white p-4 shadow-xs sm:p-5">
              <SectionHeading icon={ShieldCheck} title="Credential Security & Scope" subtitle="Use the approved secure handover process." />
              <ul className="space-y-3 text-sm leading-relaxed text-sibs-muted">
                <li className="flex items-start gap-2"><Check size={16} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden="true" /> Verify the requester and the employee before sharing access instructions.</li>
                <li className="flex items-start gap-2"><Check size={16} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden="true" /> Deliver initial secrets through a separately approved secure channel, never in ordinary email drafts.</li>
                <li className="flex items-start gap-2"><Check size={16} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden="true" /> Draft generation is local to this page; the current implementation does not send email, issue credentials, or record completion.</li>
              </ul>
            </section>
          </div>

          <p className="flex items-start gap-2 text-xs leading-relaxed text-sibs-muted">
            <ShieldCheck size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            These are proposed standardized templates based on the HR tracker description, not a verbatim copy of the original Google Sheet. Verify wording with HR before operational use.
          </p>
        </div>
      </main>
    </div>
  );
}
