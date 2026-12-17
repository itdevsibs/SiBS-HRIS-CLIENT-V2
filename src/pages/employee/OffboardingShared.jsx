import Header from '@/components/layout/Header';
import { FileText, FileSpreadsheet, FileImage, FileType, Presentation, File } from 'lucide-react';

export const ENDPOINT = '/api/employee-offboarding-records';
export const WRITE_HEADERS = {'X-Offboarding-Request':'1'};
export const PAGE_SIZE = 15;
export const LABEL = 'sibs-text-micro font-extrabold tracking-normal text-sibs-navy';
export const errorText = e => e?.response?.data?.message || e?.message || 'Request could not be completed.';
export const dateLabel = input => {
 if(!input) return '—';
 const raw = String(input).replace(' ','T');
 const value = new Date(/^\d{4}-\d{2}-\d{2}$/.test(raw)?`${raw}T12:00:00`:raw);
 return Number.isNaN(value.getTime())?'—':new Intl.DateTimeFormat('en-US',{month:'long',day:'numeric',year:'numeric'}).format(value);
};
export const timestampLabel = input => {
 if(!input) return '—';
 const value = new Date(String(input).replace(' ','T'));
 return Number.isNaN(value.getTime())?'—':new Intl.DateTimeFormat('en-US',{month:'long',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'}).format(value);
};
export const titleCase = val => String(val||'').split('-').map(x=>x ? x[0].toUpperCase()+x.slice(1):'').join(' ');
export const actorLabel = (id,name) => id ? `SiBS ID: ${id}${name ? ` - ${String(name).toUpperCase()}`:''}` : 'Not recorded';
export const fileExt = filename => String(filename||'').split('.').pop().toLowerCase();
export function FileIcon({filename}){
 const ext=fileExt(filename);
 const configs={pdf:[FileText,'PDF','border-rose-200 bg-rose-50 text-rose-700'],
  doc:[FileType,'DOC','border-blue-200 bg-blue-50 text-blue-700'],docx:[FileType,'DOCX','border-blue-200 bg-blue-50 text-blue-700'],
  xlsx:[FileSpreadsheet,'XLSX','border-emerald-200 bg-emerald-50 text-emerald-700'],
  csv:[FileSpreadsheet,'CSV','border-teal-200 bg-teal-50 text-teal-700'],
  pptx:[Presentation,'PPTX','border-orange-200 bg-orange-50 text-orange-700'],
  png:[FileImage,'PNG','border-violet-200 bg-violet-50 text-violet-700'],
  jpg:[FileImage,'JPG','border-violet-200 bg-violet-50 text-violet-700'],
  jpeg:[FileImage,'JPEG','border-violet-200 bg-violet-50 text-violet-700'],
  webp:[FileImage,'WEBP','border-violet-200 bg-violet-50 text-violet-700'],
  txt:[FileText,'TXT','border-slate-200 bg-slate-50 text-slate-700']};
 const [Icon,label,css]=configs[ext]||[File,'FILE','border-slate-200 bg-slate-50 text-slate-700'];
 return <span className={`inline-flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-lg border ${css}`} title={`${label} file`}>
  <Icon className="h-4 w-4"/><span className="mt-0.5 text-[9px] font-black">{label}</span></span>;
}
export function Badge({value}){
 const normalized=String(value||'pending').toLowerCase();
 const theme=normalized==='completed'||normalized==='saved'||normalized==='approved'?'border-emerald-200 bg-emerald-50 text-emerald-700':
 ['on-hold','declined','missing'].includes(normalized)?'border-rose-200 bg-rose-50 text-rose-700':
 normalized==='in-progress'||normalized==='scheduled'?'border-sky-200 bg-sky-50 text-sky-700':
 'border-amber-200 bg-amber-50 text-amber-800';
 return <span className={`inline-flex rounded-full border px-2.5 py-1 text-[10px] font-extrabold uppercase ${theme}`}>{titleCase(normalized)}</span>;
}
export function Detail({label,children}){
 return <div className="min-w-0"><p className="sibs-text-xs text-sibs-muted">{label}</p><div className="mt-1 break-words sibs-text-xs font-extrabold text-sibs-navy">{children||'—'}</div></div>;
}
export function Field({label,value,onChange,placeholder='',maxLength=200,rows=0,disabled=false,required=false}){
 return <label className={`block ${LABEL}`}>{label}{required?' *':''}
 {rows ? <textarea rows={rows} value={value||''} maxLength={maxLength} placeholder={placeholder} disabled={disabled} onChange={e=>onChange(e.target.value)}
   className="mt-2 w-full rounded-xl border border-sibs-border bg-sibs-surface p-3 text-xs text-sibs-navy focus:border-sibs-orange"/>:
  <input type="text" value={value||''} maxLength={maxLength} placeholder={placeholder} disabled={disabled} onChange={e=>onChange(e.target.value)}
   className="mt-2 w-full rounded-xl border border-sibs-border bg-sibs-surface p-3 text-xs text-sibs-navy focus:border-sibs-orange"/>}</label>;
}
export function Section({title,description,children}){
 return <section className="sibs-card rounded-2xl border border-sibs-border bg-white p-4 sm:p-5">
  <h3 className="font-heading text-sm font-bold text-sibs-navy">{title}</h3>{description&&<p className="mt-1 sibs-text-xs text-sibs-muted">{description}</p>}
  <div className="mt-4 border-t border-sibs-border pt-4">{children}</div>
 </section>;
}
export function Page({children}){
 return <div className="sibs-dashboard-shell"><div className="shrink-0"><Header/></div><main className="sibs-dashboard-main-wide">
  <div className="mx-auto flex min-h-full w-full max-w-[1600px] flex-col gap-5 sm:gap-6">{children}</div>
 </main></div>;
}
