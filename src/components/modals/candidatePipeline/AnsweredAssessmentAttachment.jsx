import { useState } from "react";
import api from "../../../lib/axios/api-template";
import { Download, FileText, Loader2, RefreshCcw } from "lucide-react";

export default function AnsweredAssessmentAttachment({ attachment, disabled }) {
  const { file, loading, error, retry } = attachment;
  function download() {
    if (file) downloadAttachmentBlob(file, file.name);
  }
  return (
    <div className="mt-2 rounded-[10px] border border-sibs-border bg-sibs-surface p-3">
      {loading ? <div role="status" className="flex items-center gap-2 text-xs font-semibold text-sibs-navy"><Loader2 size={16} className="animate-spin" /> Preparing answered assessment PDF…</div> : error ? (
        <div role="alert" className="space-y-2 text-xs font-semibold text-red-700">
          <p>{error}</p>
          <button type="button" onClick={retry} disabled={disabled} className="inline-flex items-center gap-2 rounded-lg border border-sibs-border bg-white px-3 py-2 text-sibs-navy disabled:opacity-50"><RefreshCcw size={14} /> Retry</button>
        </div>
      ) : file ? (
        <>
          <div className="flex items-center gap-3">
            <FileText size={22} className="shrink-0 text-sibs-orange" />
            <div className="min-w-0 flex-1">
              <p className="break-all text-xs font-extrabold text-sibs-navy">{file.name}</p>
              <p className="mt-1 text-xs text-sibs-muted">PDF · {(file.size / 1024).toFixed(1)} KB</p>
            </div>
            <button type="button" title="Download answered assessment PDF" onClick={download} disabled={disabled} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-sibs-border bg-white px-3 py-2 text-xs font-bold text-sibs-navy hover:text-sibs-orange disabled:opacity-50"><Download size={14} /> Download</button>
          </div>
          <p className="mt-2 text-xs font-semibold text-emerald-700">Automatically attached · Will be stored when you save the assessment.</p>
        </>
      ) : null}
    </div>
  );
}

function downloadAttachmentBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export function SavedAssessmentAttachment({ record, candidateId, disabled }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const filename = record?.assessmentFileName || record?.assessment_file_name || record?.assessmentAttachmentName;
  const savedName = record?.assessmentSavedFileName || record?.assessment_saved_file_name || record?.assessmentAttachmentSavedFileName;
  if (!filename) return null;
  async function download() {
    if (busy || !savedName || !candidateId) return;
    setBusy(true);
    setError("");
    try {
      const { data } = await api.get(`/api/candidate-pipeline/file/${encodeURIComponent(candidateId)}/${encodeURIComponent(savedName)}`, { responseType: "blob", withCredentials: true });
      if (!(data instanceof Blob) || !data.size || data.type.includes("application/json")) throw new Error("Attachment not available.");
      downloadAttachmentBlob(data, filename);
    } catch { setError("Unable to download the saved assessment attachment."); }
    finally { setBusy(false); }
  }
  return <div className="mb-3 rounded-lg border border-sibs-border bg-white p-3">
    <div className="flex items-center gap-2">
      <FileText size={18} className="shrink-0 text-sibs-orange" />
      <div className="min-w-0 flex-1"><p className="break-all text-xs font-bold text-sibs-navy">{filename}</p><p className="text-xs text-sibs-muted">Saved assessment attachment</p></div>
      {savedName && <button type="button" onClick={download} disabled={busy || disabled} className="inline-flex items-center gap-1 text-xs font-bold text-sibs-navy disabled:opacity-50">{busy ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />} Download</button>}
    </div>
    {error && <p role="alert" className="mt-2 text-xs text-red-700">{error}</p>}
  </div>;
}
