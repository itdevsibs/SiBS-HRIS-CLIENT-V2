import { formatNhoDate } from "@/components/recruitment/nho/nhoDateDisplay";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Eye,
  Download,
  ChevronRight,
  FileImage,
  FileSpreadsheet,
  FileText,
  Loader2,
  Trash2,
  UploadCloud,
} from "lucide-react";

import api from "../../../lib/axios/api-template";
import StatusModal from "../StatusModal";
import SelectDropdown from "@/components/ui/SelectDropdown";
import { renderNhoSpreadsheetPreview } from "./nhoSpreadsheetPreview";

import CandidateModalSummary from "../../recruitment/candidatePipeline/CandidateModalSummary";
import CandidatePipelineModalShell, {
  CandidateModalPrimaryButton,
  CandidateModalSecondaryButton,
} from "../../recruitment/candidatePipeline/CandidatePipelineModalShell";

const PREVIOUS_EMPLOYMENT_REQUIREMENTS = [
  "BIR 2316 Form",
  "Employment Certificate",
];

const MAJOR_REQUIREMENTS = [
  "Medical Records",
  "NBI Clearance",
  "Birth Certificate",
  "Valid ID",
];

const PRE_EMPLOYMENT_REQUIREMENT_GROUPS = [
  {
    id: "major",
    title: "Major Requirements",
    requirements: MAJOR_REQUIREMENTS,
  },
  {
    id: "other",
    title: "Other Requirements",
    requirements: [
      "Transcript of Records and/or Diploma",
      "ID picture (2 pcs passport size)",
      "Urinalysis, Fecalysis, Pregnancy Test, Drug Test, Chest X-ray",
      "TIN Verification Slip",
      "SSS E1 Form",
      "PhilHealth MDR",
      "Pag-IBIG MDF",
      "Vaccination Card",
    ],
  },
  {
    id: "previous-employment",
    title: "Previous Employment",
    requirements: PREVIOUS_EMPLOYMENT_REQUIREMENTS,
  },
];

const ALL_REQUIREMENTS = PRE_EMPLOYMENT_REQUIREMENT_GROUPS.flatMap(
  (group) => group.requirements,
);

const ACCEPTED_FILE_TYPES =
  ".pdf,.doc,.docx,.xls,.xlsx,.csv,.jpg,.jpeg,.png,.gif,.webp,.heic,.heif,.txt";

const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024;
const ACCEPTED_FILE_EXTENSIONS = new Set(
  ACCEPTED_FILE_TYPES.split(",").map((extension) => extension.trim().toLowerCase()),
);

function getFileExtension(fileName = "") {
  const value = cleanText(fileName).toLowerCase();
  const dotIndex = value.lastIndexOf(".");
  return dotIndex >= 0 ? value.slice(dotIndex) : "";
}

function validateSelectedRequirementFile(file) {
  if (!file) return "No file selected.";

  const extension = getFileExtension(file.name);

  if (!ACCEPTED_FILE_EXTENSIONS.has(extension)) {
    return `Unsupported file: ${file.name}. Allowed: PDF, DOC, DOCX, XLS, XLSX, CSV, JPG, JPEG, PNG, GIF, WEBP, HEIC, HEIF, and TXT.`;
  }

  if (!Number(file.size || 0)) {
    return `Empty file: ${file.name}.`;
  }

  if (Number(file.size) > MAX_FILE_SIZE_BYTES) {
    return `${file.name} exceeds the 25 MB per-file limit.`;
  }

  return "";
}

function cleanText(value) {
  return String(value ?? "").trim();
}

function normalizeRequirement(value) {
  return cleanText(value).toLowerCase().replace(/\s+/g, " ");
}

function normalizeRequirementSlug(value) {
  return cleanText(value)
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function getOfficialRequirementMatch(value = "") {
  const key = normalizeRequirementSlug(value);

  if (!key) return "";

  return (
    ALL_REQUIREMENTS.find((requirement) => {
      const requirementKey = normalizeRequirementSlug(requirement);

      return (
        key === requirementKey ||
        key.startsWith(`${requirementKey}_`) ||
        key.includes(requirementKey)
      );
    }) || ""
  );
}

function getOfficialRequirementFromFile(file = {}) {
  const directRequirement =
    file.requirement || file.label || file.category || file.title || "";

  const directMatch = getOfficialRequirementMatch(directRequirement);

  if (directMatch) return directMatch;

  const filename =
    file.savedFileName ||
    file.saved_file_name ||
    file.filename ||
    file.storedFileName ||
    file.stored_file_name ||
    file.fileName ||
    file.name ||
    file.originalName ||
    file.originalname ||
    "";

  return getOfficialRequirementMatch(filename);
}

function isOfficialNhoFile(file = {}) {
  return Boolean(getOfficialRequirementFromFile(file));
}

function isMajorRequirement(requirement = "") {
  const key = normalizeRequirement(requirement);

  return MAJOR_REQUIREMENTS.some(
    (majorRequirement) => normalizeRequirement(majorRequirement) === key,
  );
}

function formatFileSize(size = 0) {
  const numberSize = Number(size || 0);

  if (!numberSize) return "—";

  const kb = numberSize / 1024;

  if (kb < 1024) {
    return `${kb.toFixed(1)} KB`;
  }

  return `${(kb / 1024).toFixed(1)} MB`;
}

function formatUploadedDate(value = "") {
  return formatNhoDate(value);
}

function getFileIcon(fileName = "") {
  const value = String(fileName || "").toLowerCase();

  if (/\.(jpg|jpeg|png|gif|webp|heic|heif)$/i.test(value)) return FileImage;
  if (/\.(xls|xlsx|csv)$/i.test(value)) return FileSpreadsheet;

  return FileText;
}

function getApiErrorMessage(error, fallback = "Request failed.") {
  return (
    error?.response?.data?.message ||
    error?.response?.data?.error ||
    error?.message ||
    fallback
  );
}

function getResolvedFileUrl(fileUrl = "") {
  const value = cleanText(fileUrl);

  if (!value) return "";

  if (
    value.startsWith("http://") ||
    value.startsWith("https://") ||
    value.startsWith("data:") ||
    value.startsWith("blob:")
  ) {
    return value;
  }

  const apiBaseUrl = cleanText(api.defaults?.baseURL || import.meta.env.VITE_API_URL).replace(/\/+$/, "").replace(/\/api$/, "");

  if (value.startsWith("/api/") && apiBaseUrl) {
    return `${apiBaseUrl}${value}`;
  }

  return value;
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;

    reader.readAsDataURL(file);
  });
}

function isRawBrowserFile(file) {
  return typeof File !== "undefined" && file instanceof File;
}

function normalizeUploadedFile(file = {}) {
  const savedFileName =
    file.savedFileName ||
    file.saved_file_name ||
    file.filename ||
    file.storedFileName ||
    file.stored_file_name ||
    "";

  /*
   * Use the physical server filename for persisted files. Pending browser
   * uploads do not have savedFileName yet, so they continue to show their
   * original local filename until Save completes.
   */
  const fileName =
    savedFileName ||
    file.fileName ||
    file.name ||
    file.originalName ||
    file.originalname ||
    "";

  const fileUrl =
    file.fileUrl ||
    file.url ||
    file.dataUrl ||
    file.previewUrl ||
    file.downloadUrl ||
    "";

  const filePath =
    file.filePath || file.storedPath || file.stored_path || file.path || "";

  const officialRequirement = getOfficialRequirementFromFile({
    ...file,
    savedFileName,
    fileName,
  });

  return {
    ...file,
    id:
      file.id ||
      file.fileId ||
      file.file_id ||
      `${officialRequirement || "FILE"}-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 8)}`,
    requirement:
      officialRequirement ||
      file.requirement ||
      file.label ||
      file.category ||
      "",
    fileName,
    savedFileName,
    filename: file.filename || savedFileName,
    fileSize: file.fileSize || file.size || file.file_size || 0,
    fileType:
      file.fileType ||
      file.type ||
      file.mimetype ||
      file.mimeType ||
      file.file_type ||
      "application/octet-stream",
    fileUrl,
    filePath,
    storedPath: file.storedPath || file.stored_path || filePath,
    uploadedAt:
      file.uploadedAt ||
      file.uploaded_at ||
      file.createdAt ||
      file.created_at ||
      file.updatedAt ||
      file.updated_at ||
      "",
    uploadedBy:
      file.uploadedBy ||
      file.uploaded_by ||
      file.createdBy ||
      file.created_by ||
      file.updatedBy ||
      file.updated_by ||
      "",
    applicantFolderName:
      file.applicantFolderName ||
      file.applicant_folder_name ||
      file.folderName ||
      file.folder_name ||
      "",
    rawFile: file.rawFile || null,
  };
}

function normalizeOfficialUploadedFile(file = {}) {
  if (!isOfficialNhoFile(file)) return null;

  return normalizeUploadedFile(file);
}

function filterOfficialUploadedFiles(files = []) {
  return files
    .filter(Boolean)
    .map(normalizeOfficialUploadedFile)
    .filter(Boolean);
}

function getFilesFromApiPayload(payload) {
  const responsePayload = payload?.data ?? payload;

  if (Array.isArray(responsePayload)) return responsePayload;
  if (Array.isArray(responsePayload?.files)) return responsePayload.files;
  if (Array.isArray(responsePayload?.data?.files)) {
    return responsePayload.data.files;
  }
  if (Array.isArray(responsePayload?.candidate?.nhoFiles)) {
    return responsePayload.candidate.nhoFiles;
  }
  if (Array.isArray(responsePayload?.candidate?.nho_files)) {
    return responsePayload.candidate.nho_files;
  }
  if (Array.isArray(responsePayload?.data?.nhoFiles)) {
    return responsePayload.data.nhoFiles;
  }
  if (Array.isArray(responsePayload?.data?.nho_files)) {
    return responsePayload.data.nho_files;
  }
  if (Array.isArray(responsePayload?.data?.candidate?.nhoFiles)) {
    return responsePayload.data.candidate.nhoFiles;
  }
  if (Array.isArray(responsePayload?.data?.candidate?.nho_files)) {
    return responsePayload.data.candidate.nho_files;
  }

  return [];
}

function getCandidateFromApiPayload(payload) {
  const responsePayload = payload?.data ?? payload;

  return (
    responsePayload?.candidate ||
    responsePayload?.data?.candidate ||
    responsePayload?.data ||
    null
  );
}

function calculateProgress(files = [], requirements = ALL_REQUIREMENTS) {
  const uploadedRequirementMap = new Map();

  filterOfficialUploadedFiles(files).forEach((file) => {
    const key = normalizeRequirement(file?.requirement);

    if (key) {
      uploadedRequirementMap.set(key, file);
    }
  });

  const completed = requirements.filter((requirement) =>
    uploadedRequirementMap.has(normalizeRequirement(requirement)),
  ).length;

  const total = requirements.length;
  const percent = total ? Math.round((completed / total) * 100) : 0;

  return {
    completed,
    total,
    percent,
    isComplete: total > 0 && completed >= total,
  };
}

function calculateMajorProgress(files = []) {
  return calculateProgress(files, MAJOR_REQUIREMENTS);
}

function getMajorProgressFromApiPayload(payload, fallbackFiles = []) {
  const responsePayload = payload?.data ?? payload;

  return (
    responsePayload?.majorProgress ||
    responsePayload?.data?.majorProgress ||
    responsePayload?.candidate?.majorNhoUploadProgress ||
    responsePayload?.candidate?.major_nho_upload_progress ||
    responsePayload?.data?.candidate?.majorNhoUploadProgress ||
    responsePayload?.data?.candidate?.major_nho_upload_progress ||
    calculateMajorProgress(fallbackFiles)
  );
}

function getRoutedStageFromApiPayload(payload) {
  const responsePayload = payload?.data ?? payload;

  return (
    responsePayload?.routedStage ||
    responsePayload?.data?.routedStage ||
    responsePayload?.candidate?.currentStage ||
    responsePayload?.candidate?.current_stage ||
    responsePayload?.candidate?.currentPipelineStage ||
    responsePayload?.candidate?.current_pipeline_stage ||
    responsePayload?.data?.candidate?.currentStage ||
    responsePayload?.data?.candidate?.current_stage ||
    responsePayload?.data?.candidate?.currentPipelineStage ||
    responsePayload?.data?.candidate?.current_pipeline_stage ||
    responsePayload?.data?.currentStage ||
    responsePayload?.data?.current_stage ||
    ""
  );
}

function dedupeFiles(files = []) {
  const map = new Map();

  filterOfficialUploadedFiles(files).forEach((normalizedFile) => {
    const requirementKey = normalizeRequirement(normalizedFile.requirement);
    const fileIdentity = cleanText(
      normalizedFile.storedPath ||
        normalizedFile.filePath ||
        normalizedFile.savedFileName ||
        normalizedFile.filename ||
        normalizedFile.fileUrl ||
        normalizedFile.id ||
        normalizedFile.fileName,
    ).toLowerCase();

    if (!requirementKey || !fileIdentity) return;

    const key = `${requirementKey}::${fileIdentity}`;

    if (!map.has(key)) {
      map.set(key, normalizedFile);
    }
  });

  return Array.from(map.values());
}

function getRequirementSortIndex(requirement = "") {
  const requirementKey = normalizeRequirement(requirement);

  const index = ALL_REQUIREMENTS.findIndex(
    (item) => normalizeRequirement(item) === requirementKey,
  );

  return index === -1 ? 9999 : index;
}

function sortUploadedFiles(files = []) {
  return filterOfficialUploadedFiles(files)
    .filter((file) => file?.fileName || file?.fileUrl)
    .slice()
    .sort((a, b) => {
      const requirementSort =
        getRequirementSortIndex(a.requirement) -
        getRequirementSortIndex(b.requirement);

      if (requirementSort !== 0) return requirementSort;

      return cleanText(a.fileName).localeCompare(cleanText(b.fileName));
    });
}

function RequirementCard({
  requirement,
  uploadedFiles = [],
  disabled = false,
  onUpload,
  onSelect,
  onValidationError,
}) {
  const inputRef = useRef(null);
  const hasFiles = uploadedFiles.length > 0;
  const major = isMajorRequirement(requirement);

  async function handleFileChange(event) {
    const selectedFiles = Array.from(event.target.files || []);

    if (selectedFiles.length === 0) return;

    const validFiles = [];
    const errors = [];

    for (const file of selectedFiles) {
      const validationError = validateSelectedRequirementFile(file);

      if (validationError) {
        errors.push(validationError);
        continue;
      }

      const fileUrl = await readFileAsDataUrl(file);

      validFiles.push(
        normalizeUploadedFile({
          id: `FILE-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          requirement,
          fileName: file.name,
          savedFileName: "",
          filename: "",
          fileSize: file.size,
          fileType: file.type || "application/octet-stream",
          fileUrl,
          filePath: "",
          storedPath: "",
          uploadedAt: new Date().toISOString(),
          rawFile: file,
        }),
      );
    }

    if (validFiles.length > 0) {
      onUpload(requirement, validFiles);
    }

    if (errors.length > 0) {
      onValidationError?.(errors.join("\n"));
    }

    event.target.value = "";
  }

  return (
    <div
      className={`rounded-[10px] border p-4 transition ${
        hasFiles
          ? "border-emerald-200 bg-emerald-50/50"
          : "border-sibs-border bg-sibs-surface"
      }`}
    >
      <div className="flex min-w-0 items-start gap-3">
        <div
          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] border ${
            hasFiles
              ? "border-emerald-500 bg-emerald-500 text-white"
              : "border-sibs-border bg-white"
          }`}
        >
          {hasFiles && <Check size={14} strokeWidth={3} />}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-start justify-between gap-2">
            {hasFiles ? (
              <button type="button" disabled={disabled} title={requirement}
                onClick={() => onSelect(uploadedFiles[0])}
                className="min-w-0 truncate text-left text-sm font-extrabold text-sibs-navy hover:underline disabled:opacity-70">
                {requirement}
              </button>
            ) : (
              <p title={requirement} className="min-w-0 truncate text-sm font-extrabold text-sibs-navy">{requirement}</p>
            )}

            <div className="flex shrink-0 items-center gap-2">
              {major && (
                <span className="rounded-full border border-blue-100 bg-blue-50 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-sibs-navy">
                  Major
                </span>
              )}

              {hasFiles && (
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700">
                  {uploadedFiles.length} file{uploadedFiles.length === 1 ? "" : "s"}
                </span>
              )}
            </div>
          </div>

          {hasFiles ? (
            <div className="mt-3 space-y-2">
              {uploadedFiles.map((uploadedFile) => {
                const FileIcon = getFileIcon(uploadedFile.fileName);

                return (
                  <div
                    key={`${uploadedFile.id}-${uploadedFile.fileName}-${uploadedFile.fileUrl}`}
                    className="flex min-w-0 items-center gap-2 rounded-[10px] border border-emerald-100 bg-white px-3 py-2"
                  >
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => onSelect(uploadedFile)}
                      title={`File actions: ${uploadedFile.fileName || "Uploaded file"}`}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left disabled:cursor-not-allowed disabled:opacity-70"
                    >
                      <FileIcon size={17} className="shrink-0 text-emerald-700" />

                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-extrabold text-emerald-800">
                          {uploadedFile.fileName || "Uploaded file"}
                        </span>

                        <span className="mt-0.5 block truncate text-[11px] font-bold text-emerald-700/80">
                          {formatFileSize(uploadedFile.fileSize)}
                        </span>
                      </span>
                      <ChevronRight size={16} className="shrink-0 text-emerald-700" />
                    </button>


                  </div>
                );
              })}
            </div>
          ) : (
            <div className="mt-3 rounded-[10px] border border-dashed border-sibs-border bg-white px-3 py-3 text-xs font-bold text-sibs-muted">
              No uploaded file yet.
            </div>
          )}
        </div>
      </div>

      <button
        type="button"
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
        className={`mt-3 flex h-8.5 2xl:h-10 w-full items-center justify-between rounded-[10px] border border-dashed px-3 text-left sibs-text-xs font-extrabold transition disabled:cursor-not-allowed disabled:opacity-70 ${
          hasFiles
            ? "border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50"
            : "border-sibs-border bg-white text-sibs-navy hover:bg-sky-50/50"
        }`}
      >
        <span className="truncate">
          {hasFiles ? "Add more files" : "Upload files for this requirement"}
        </span>

        <UploadCloud size={17} className="shrink-0" />
      </button>

      <input
        ref={inputRef}
        type="file"
        multiple
        accept={ACCEPTED_FILE_TYPES}
        disabled={disabled}
        onChange={handleFileChange}
        className="hidden"
      />
    </div>
  );
}

async function getNhoFileBlob(rawFile, resolvedFileUrl, signal) {
  if (isRawBrowserFile(rawFile)) return rawFile;
  if (!resolvedFileUrl) throw new Error("No file is available.");
  let blob;
  if (/^(data:|blob:)/i.test(resolvedFileUrl)) {
    const response = await fetch(resolvedFileUrl, { signal });
    if (!response.ok) throw new Error("Unable to retrieve the file.");
    blob = await response.blob();
  } else {
    const response = await api.get(resolvedFileUrl, {
      withCredentials: true,
      responseType: "blob",
      signal,
    });
    blob = response.data;
  }
  if (!(blob instanceof Blob) || !blob.size ||
      /^(application\/(?:[^;]+\+)?json|text\/html)(?:;|$)/i.test(blob.type)) {
    throw new Error("The server did not return a valid document.");
  }
  return blob;
}

async function renderNhoWordPreview(blob) {
  const [{ renderAsync }, { default: DOMPurify }] = await Promise.all([
    import("docx-preview"),
    import("dompurify"),
  ]);
  const content = document.createElement("div");
  const styles = document.createElement("div");
  await renderAsync(blob, content, styles, {
    className: "nho-word",
    inWrapper: true,
    useBase64URL: true,
    renderAltChunks: false,
    renderComments: false,
    ignoreLastRenderedPageBreak: false,
  });

  // Do not inject uploaded document HTML into the HRIS application DOM.
  // Word content is sanitized and isolated in a scriptless, network-blocked iframe.
  const safeMarkup = DOMPurify.sanitize(content.innerHTML, {
    FORBID_TAGS: ["style", "script", "iframe", "object", "embed", "form", "base", "link", "meta"],
    FORBID_ATTR: ["href", "srcset", "action", "formaction", "target"],
  });
  const css = Array.from(styles.querySelectorAll("style"), (node) => node.textContent || "")
    .join("\n").replace(/<\/style/gi, "<\\/style");

  return `<!doctype html><html><head><meta charset="utf-8">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data: blob:; font-src data: blob:; base-uri 'none'; form-action 'none'">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <style>${css}
      html,body{margin:0;background:#eef2f6;}
      .nho-word-wrapper{padding:8px!important;background:#eef2f6!important;align-items:center!important;}
      .nho-word-wrapper>section.nho-word{max-width:100%!important;box-sizing:border-box;overflow-wrap:anywhere;}
      @media(max-width:720px){
        .nho-word-wrapper>section.nho-word{width:100%!important;min-height:0!important;padding:7%!important;}
        .nho-word-wrapper table{max-width:100%!important;}
        .nho-word-wrapper img{max-width:100%!important;height:auto!important;}
      }
    </style></head><body>${safeMarkup}</body></html>`;
}

function FilePreviewPanel({ file, disabled = false, onRemove, mode, onModeChange, readOnly = false, fileSelector = null }) {
  const [downloading, setDownloading] = useState(false);
  const [actionError, setActionError] = useState("");
  const [preview, setPreview] = useState(null);
  const [sheetIndex, setSheetIndex] = useState(0);
  const blobRef = useRef(null);
  const rawFile = file?.rawFile;
  const resolvedFileUrl = getResolvedFileUrl(file?.fileUrl);
  const fileName = file?.fileName || "";
  const fileType = file?.fileType || "";
  const hasLocalFile = isRawBrowserFile(rawFile);
  const canAccess = Boolean(hasLocalFile || resolvedFileUrl);
  const isImage = /^image\/(jpeg|png|gif|webp)$/i.test(fileType) ||
    /\.(jpg|jpeg|png|gif|webp)$/i.test(fileName);
  const isPdf = fileType === "application/pdf" || /\.pdf$/i.test(fileName);
  const isDocx = fileType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    /\.docx$/i.test(fileName);
  const isXlsx = /\.xlsx$/i.test(fileName) ||
    fileType === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  const kind = isImage ? "image" : isPdf ? "pdf" : isDocx ? "docx" : isXlsx ? "xlsx" : "";
  // Keep the dialog mounted while the selected file changes. Tag asynchronous
  // preview results so the previous file cannot render under the new filename.
  const previewSource = useMemo(
    () => ({ rawFile, resolvedFileUrl, kind, canAccess, fileName }),
    [rawFile, resolvedFileUrl, kind, canAccess, fileName]
  );
  const currentPreview = preview?.source === previewSource ? preview : {
    kind, url: "", html: "", error: "", loading: Boolean(kind && canAccess),
  };

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    let objectUrl = "";
    blobRef.current = null;
    setSheetIndex(0);
    setActionError("");
    setPreview({ source: previewSource, kind, url: "", html: "", error: "", loading: Boolean(kind && canAccess) });
    if (kind && canAccess) {
      (async () => {
        try {
          const blob = await getNhoFileBlob(rawFile, resolvedFileUrl, controller.signal);
          if (!active) return;
          blobRef.current = { source: previewSource, blob };
          if (kind === "docx") {
            const html = await renderNhoWordPreview(blob);
            if (active) setPreview({ source: previewSource, kind, html, url: "", error: "", loading: false });
          } else if (kind === "xlsx") {
            const sheets = await renderNhoSpreadsheetPreview(blob);
            if (active) setPreview({ source: previewSource, kind, sheets, url: "", html: "", error: "", loading: false });
          } else {
            // Some stored files are served as application/octet-stream.
            const mime = kind === "pdf" ? "application/pdf" :
              (/^image\//i.test(blob.type) ? blob.type :
                /\.png$/i.test(fileName) ? "image/png" :
                /\.gif$/i.test(fileName) ? "image/gif" :
                /\.webp$/i.test(fileName) ? "image/webp" : "image/jpeg");
            objectUrl = URL.createObjectURL(blob.slice(0, blob.size, mime));
            if (active) setPreview({ source: previewSource, kind, url: objectUrl, html: "", error: "", loading: false });
          }
        } catch (error) {
          if (active) setPreview({ source: previewSource, kind, url: "", html: "", loading: false,
            error: getApiErrorMessage(error, "Unable to display the file. You can still try downloading it.") });
        }
      })();
    }
    return () => {
      active = false;
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [previewSource]);

  if (!file) {
    return (
      <div className="flex min-h-[320px] flex-col items-center justify-center rounded-[10px] border border-dashed border-sibs-border bg-sibs-surface p-6 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-[10px] border border-sibs-border bg-white text-sibs-navy shadow-sm">
          <FileText size={27} />
        </div>
        <p className="mt-4 text-base font-extrabold text-sibs-navy">No file selected</p>
        <p className="mt-2 max-w-xs text-sm font-semibold leading-6 text-sibs-muted">Select an uploaded file to view its preview and actions.</p>
      </div>
    );
  }

  const FileIcon = getFileIcon(fileName);
  async function downloadFile() {
    if (!canAccess || disabled || downloading) return;
    setActionError("");
    setDownloading(true);
    try {
      const blob = blobRef.current?.source === previewSource
        ? blobRef.current.blob
        : await getNhoFileBlob(rawFile, resolvedFileUrl);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName || file.savedFileName || "document";
      document.body.appendChild(link);
      try { link.click(); } finally {
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch (error) {
      setActionError(getApiErrorMessage(error, "Unable to download the file. Please try again."));
    } finally {
      setDownloading(false);
    }
  }

  function renderPreview(large = false) {
    if (currentPreview.loading) return <div role="status" className="flex min-h-32 items-center justify-center gap-2 text-xs font-bold text-sibs-muted"><Loader2 size={18} className="animate-spin" /> Loading preview...</div>;
    if (currentPreview.error) return <p role="alert" className="p-3 text-xs font-semibold text-red-700">{currentPreview.error}</p>;
    if (currentPreview.kind === "image" && currentPreview.url) return <img src={currentPreview.url} alt={fileName} className={`${large ? "max-h-[65dvh]" : "max-h-[420px]"} w-full object-contain`} onError={() => setPreview((previous) => previous?.source === previewSource ? ({ ...previous, error: "This image could not be displayed. Try downloading the file." }) : previous)} />;
    if (currentPreview.kind === "pdf" && currentPreview.url) return <iframe src={currentPreview.url} title={`${fileName} – PDF preview`} className={`${large ? "h-[65dvh]" : "h-[420px]"} w-full rounded-lg border border-sibs-border`} />;
    if (currentPreview.kind === "docx" && currentPreview.html) return <iframe sandbox="" srcDoc={currentPreview.html} title={`${fileName} – Word document preview`} className={`${large ? "h-[65dvh]" : "h-[420px]"} w-full rounded-lg border border-sibs-border`} />;
    if (currentPreview.kind === "xlsx" && currentPreview.sheets?.length) {
      const selectedSheet = currentPreview.sheets[sheetIndex] || currentPreview.sheets[0];
      return <div className="min-w-0 space-y-2">
        <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-700">
          <FileSpreadsheet size={17} className="shrink-0" /> Excel Workbook
        </div>
        <div className="block space-y-1 text-xs font-bold text-sibs-muted">
          Worksheet
          <SelectDropdown
            label="Worksheet"
            hideLabel
            value={String(sheetIndex)}
            options={currentPreview.sheets.map((sheet, index) => ({ value: index, label: sheet.name }))}
            onChange={(value) => setSheetIndex(Number(value))}
            clearable={false}
            placeholder="Worksheet"
          />
        </div>
        <iframe sandbox="" srcDoc={selectedSheet.html}
          title={`${fileName} – ${selectedSheet.name} – Excel preview`}
          className={`${large ? "h-[65dvh]" : "h-[420px]"} w-full rounded-lg border border-sibs-border`} />
        <p className="text-[11px] font-semibold text-sibs-muted">Read-only spreadsheet preview. Use Download File for the original workbook.</p>
      </div>;
    }
    return <p className="p-3 text-xs font-semibold leading-5 text-sibs-muted">{canAccess ? "A visual preview is not available for this file type. Download the original file to open it." : "The file is unavailable for preview."}</p>;
  }

  const closeActions = () => { if (!downloading) onModeChange(null); };

  return (
    <>
    {!readOnly && <div className="rounded-[10px] border border-sibs-border bg-sibs-surface p-5">
      <div className="flex items-start gap-3">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[10px] bg-white text-sibs-navy shadow-sm">
          <FileIcon size={24} />
        </div>

        <div className="min-w-0">
          <p className="text-xs font-extrabold uppercase tracking-wide text-sibs-navy">
            Selected File
          </p>

          <h3
            title={file.fileName}
            className="mt-1 break-words text-base font-extrabold text-sibs-navy"
          >
            {file.fileName || "Uploaded file"}
          </h3>

          <p className="mt-1 text-xs font-bold text-sibs-muted">
            {formatFileSize(file.fileSize)}
          </p>
        </div>
      </div>

      <div className="mt-5 space-y-3 rounded-[10px] border border-sibs-border bg-white p-4">
        <div>
          <p className="text-[11px] font-extrabold uppercase tracking-wide text-sibs-muted">
            Requirement
          </p>

          <p className="mt-1 text-sm font-bold text-sibs-navy">
            {file.requirement || "—"}
          </p>
        </div>

        <div>
          <p className="text-[11px] font-extrabold uppercase tracking-wide text-sibs-muted">
            Uploaded At
          </p>

          <p className="mt-1 text-sm font-bold text-sibs-navy">
            {formatUploadedDate(file.uploadedAt)}
          </p>
        </div>

        {file.uploadedBy && (
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-wide text-sibs-muted">
              Uploaded By
            </p>

            <p className="mt-1 break-words text-sm font-bold text-sibs-navy">
              {file.uploadedBy}
            </p>
          </div>
        )}

        {file.applicantFolderName && (
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-wide text-sibs-muted">
              Server Folder
            </p>

            <p className="mt-1 break-words text-sm font-bold text-sibs-navy">
              {file.applicantFolderName}
            </p>
          </div>
        )}
      </div>


      <div className="mt-4 rounded-[10px] border border-sibs-border bg-white p-3" aria-label="File preview">
        {renderPreview()}
      </div>
      <button type="button" disabled={disabled} onClick={() => { setActionError(""); onModeChange("actions"); }}
        className="mt-3 flex min-h-9 w-full items-center justify-center gap-2 rounded-[10px] border border-sibs-border bg-white px-3 py-2 text-xs font-extrabold text-sibs-navy hover:bg-sky-50 disabled:opacity-50">
        <FileText size={15} /> File Actions
      </button>
    </div>}
    <StatusModal
      key={mode || "closed"}
      open={mode === "view" || (!readOnly && mode === "actions")}
      type="info"
      icon={mode === "view" ? Eye : FileIcon}
      title={mode === "view" ? "View File" : "File Actions"}
      subtitle="Pre-Employment Requirements"
      message={fileName || "Uploaded file"}
      maxWidth={mode === "view" ? "max-w-4xl" : "max-w-sm"}
      onClose={closeActions}
      closeOnEscape
      lockScroll={false}
    >
      {!readOnly && mode === "actions" ? (
        <div className="mt-4 space-y-2">
          <button type="button" disabled={disabled || !canAccess || downloading}
            onClick={() => { setActionError(""); onModeChange("view"); }}
            className="flex min-h-11 w-full items-center gap-3 rounded-[10px] bg-sibs-navy px-4 py-2 text-sm font-extrabold text-white hover:opacity-90 disabled:opacity-50">
            <Eye size={18} /> View File
          </button>
          <button type="button" disabled={disabled || !canAccess || downloading}
            onClick={downloadFile}
            className="flex min-h-11 w-full items-center gap-3 rounded-[10px] border border-sibs-border bg-white px-4 py-2 text-sm font-extrabold text-sibs-navy hover:bg-sky-50 disabled:opacity-50">
            {downloading ? <Loader2 size={18} className="animate-spin" /> : <Download size={18} />}
            {downloading ? "Downloading..." : "Download File"}
          </button>
          <button type="button" disabled={disabled || downloading}
            onClick={() => { onModeChange(null); onRemove?.(file); }}
            className="flex min-h-11 w-full items-center gap-3 rounded-[10px] border border-red-200 bg-white px-4 py-2 text-sm font-extrabold text-red-600 hover:bg-red-50 disabled:opacity-50">
            <Trash2 size={18} /> Delete File
          </button>
        </div>
      ) : mode === "view" ? (
        <div className="mt-4 space-y-3">
          {fileSelector}
          {readOnly ? (
            <div className="min-h-[65dvh] flex flex-col justify-center" aria-busy={currentPreview.loading}>
              {renderPreview(true)}
            </div>
          ) : renderPreview(true)}
          <button type="button" disabled={disabled || !canAccess || downloading} onClick={downloadFile}
            className="sibs-modal-btn-secondary flex w-full items-center justify-center gap-2">
            {downloading ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />} {downloading ? "Downloading..." : "Download File"}
          </button>
          {!readOnly && <button type="button" disabled={downloading} onClick={() => { setActionError(""); onModeChange("actions"); }}
            className="sibs-modal-btn-secondary w-full">Back to File Actions</button>}
        </div>
      ) : null}
      {actionError && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-2 text-xs font-semibold text-red-700">{actionError}</p>}
    </StatusModal>
    </>
  );
}


// Read-only requirement viewer for the internal live Applicant / Employee Portal.
// Use the candidate-scoped authenticated file route; never open an arbitrary URL
// stored in metadata or expose upload/delete controls from this entry point.
function normalizeRequirementViewerFile(file, candidateId) {
  const normalized = normalizeUploadedFile(file);
  const id = cleanText(candidateId);
  const prefix = `/api/candidate-pipeline/file/${encodeURIComponent(id)}/`;
  let filename = cleanText(normalized.savedFileName || file.storedFileName || file.stored_file_name);
  if (!filename && normalized.fileUrl.startsWith(prefix)) {
    try { filename = decodeURIComponent(normalized.fileUrl.slice(prefix.length)); }
    catch { filename = ""; }
  }
  const valid = id && filename && !/[\\/\x00-\x1f]/.test(filename) &&
    filename !== "." && filename !== "..";
  return {
    ...normalized,
    rawFile: null,
    fileUrl: valid ? `${prefix}${encodeURIComponent(filename)}` : "",
  };
}

export function NhoRequirementFileViewer({ candidateId, files, onClose }) {
  const [index, setIndex] = useState(0);
  const records = useMemo(() => (Array.isArray(files) ? files : [])
    .filter(file => file && typeof file === "object")
    .map(file => normalizeRequirementViewerFile(file, candidateId)), [files, candidateId]);
  const selectedIndex = Math.min(index, Math.max(0, records.length - 1));
  const selected = records[selectedIndex];
  if (!selected) return null;
  return <FilePreviewPanel
    key={candidateId}
    file={selected}
    readOnly
    mode="view"
    onModeChange={onClose}
    fileSelector={records.length > 1 ? (
      <SelectDropdown
        label={`Uploaded file (${selectedIndex + 1} of ${records.length})`}
        value={String(selectedIndex)}
        options={records.map((file, i) => ({
          value: String(i),
          label: file.fileName || `File ${i + 1}`,
        }))}
        onChange={(value) => setIndex(Number(value))}
        placeholder="Select uploaded file"
        clearable={false}
        labelClassName="text-xs font-bold text-sibs-muted"
      />
    ) : null}
  />;
}

function UploadedFilesList({ files = [], disabled = false, onSelect }) {
  const uploadedFiles = useMemo(() => sortUploadedFiles(files), [files]);

  return (
    <div className="border-t border-sibs-border pt-5">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h4 className="text-base font-extrabold text-sibs-navy">
            Uploaded Files List
          </h4>

          <p className="mt-1 text-sm font-semibold leading-6 text-sibs-muted">
            Complete list of official NHO files uploaded under the
            pre-employment requirements.
          </p>
        </div>

        <span className="inline-flex w-fit rounded-full bg-sibs-surface px-3 py-1 text-xs font-extrabold text-sibs-navy">
          {uploadedFiles.length} upload{uploadedFiles.length === 1 ? "" : "s"}
        </span>
      </div>

      {uploadedFiles.length === 0 ? (
        <div className="rounded-[10px] border border-dashed border-sibs-border bg-sibs-surface p-5 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-[10px] bg-white text-sibs-navy shadow-sm">
            <FileText size={23} />
          </div>

          <p className="mt-3 text-sm font-extrabold text-sibs-navy">
            No uploaded files yet
          </p>

          <p className="mt-1 text-xs font-semibold leading-5 text-sibs-muted">
            Official uploaded files will appear here after selecting a
            requirement file.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {uploadedFiles.map((file) => {
            const FileIcon = getFileIcon(file.fileName);

            return (
              <div
                key={`${file.requirement}-${file.id}-${file.fileName}`}
                className="rounded-[10px] border border-sibs-border bg-sibs-surface p-3 transition hover:border-sibs-navy/30 hover:bg-white"
              >
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onSelect?.(file)}
                    className="flex min-w-0 flex-1 items-start gap-3 text-left disabled:cursor-not-allowed disabled:opacity-70"
                  >
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] bg-white text-sibs-navy shadow-sm">
                      <FileIcon size={21} />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <p
                          title={file.requirement}
                          className="truncate text-[11px] font-extrabold uppercase tracking-wide text-sibs-navy"
                        >
                          {file.requirement || "Uploaded Requirement"}
                        </p>

                        {isMajorRequirement(file.requirement) && (
                          <span className="rounded-full border border-blue-100 bg-blue-50 px-2 py-0.5 text-[9px] font-extrabold uppercase text-sibs-navy">
                            Major
                          </span>
                        )}
                      </div>

                      <p
                        title={file.fileName}
                        className="mt-1 truncate text-sm font-extrabold text-sibs-navy"
                      >
                        {file.fileName || "Uploaded file"}
                      </p>

                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] font-bold text-sibs-muted">
                        <span>{formatFileSize(file.fileSize)}</span>
                        <span>•</span>
                        <span>{formatUploadedDate(file.uploadedAt)}</span>
                      </div>
                    </div>
                    <ChevronRight size={17} className="shrink-0 self-center text-sibs-muted" />
                  </button>

                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function NhoUploadModal({
  open,
  onClose,
  candidateId = "",
  candidatePublicId = "",
  candidateName = "Candidate",
  candidateEmail = "",
  initialFiles = [],
  stayOnNhoPage = false,
  currentFile = null,
  previousEmploymentEnabled: _initialPreviousEmploymentEnabled = true,
  onSave,
  onFilesChanged,
  onDeleteResult,
}) {
  const onSaveRef = useRef(onSave);
  const onFilesChangedRef = useRef(onFilesChanged);
  const onDeleteResultRef = useRef(onDeleteResult);
  const initialFilesRef = useRef(initialFiles);
  const currentFileRef = useRef(currentFile);
  const latestRequestRef = useRef(0);

  const [files, setFiles] = useState([]);
  const [selectedFile, setSelectedFile] = useState(null);
  const [fileActionMode, setFileActionMode] = useState(null);
  useEffect(() => { setFileActionMode(null); }, [open, candidateId, candidatePublicId]);
  useEffect(() => { if (!selectedFile) setFileActionMode(null); }, [selectedFile]);
  const [isLoadingFiles, setIsLoadingFiles] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deletingFile, setDeletingFile] = useState(false);
  const [deleteStatus, setDeleteStatus] = useState({ open: false, type: "success", title: "", message: "" });

  // Use the linked public candidate ID to recover the numeric Pipeline ID
  // when Talent Pool's list row hasn't loaded its Pipeline relationship.
  const [resolvedIdentity, setResolvedIdentity] = useState(null);
  const [resolvingIdentity, setResolvingIdentity] = useState(false);
  const [identityError, setIdentityError] = useState("");
  const suppliedCandidateId = cleanText(candidateId);
  const directDatabaseId = /^\d+$/.test(suppliedCandidateId)
    ? suppliedCandidateId
    : "";
  const publicId = cleanText(candidatePublicId) || (directDatabaseId ? "" : suppliedCandidateId);
  const recoveredId = resolvedIdentity?.publicId === publicId
    ? cleanText(resolvedIdentity.id)
    : "";
  const effectiveCandidateId = directDatabaseId || recoveredId;

  useEffect(() => {
    if (!open || directDatabaseId || !publicId) {
      setResolvingIdentity(false);
      setIdentityError("");
      return undefined;
    }

    let cancelled = false;
    setResolvedIdentity(null);
    setResolvingIdentity(true);
    setIdentityError("");
    async function resolve() {
      try {
        const response = await api.get(
          `/api/candidate-pipeline/${encodeURIComponent(publicId)}`,
          { withCredentials: true, params: { _t: Date.now() } },
        );
        const payload = response?.data || {};
        const row = payload?.candidate || payload?.data?.candidate || payload?.data || {};
        const rowIds = [row?.candidateId, row?.candidate_id,
          row?.candidateApplicationId, row?.candidate_application_id]
          .map(cleanText).filter(Boolean);
        const dbId = cleanText(row?.dbId || row?.id);
        if (!rowIds.includes(publicId) || !/^\d+$/.test(dbId)) {
          throw new Error("The linked Candidate Pipeline record could not be verified.");
        }
        if (!cancelled) setResolvedIdentity({ publicId, id: dbId });
      } catch (error) {
        if (!cancelled) setIdentityError(
          getApiErrorMessage(error, "Unable to resolve the linked Candidate Pipeline record."),
        );
      } finally {
        if (!cancelled) setResolvingIdentity(false);
      }
    }
    void resolve();
    return () => { cancelled = true; };
  }, [open, directDatabaseId, publicId]);


  useEffect(() => {
    onSaveRef.current = onSave;
  }, [onSave]);

  useEffect(() => {
    onFilesChangedRef.current = onFilesChanged;
  }, [onFilesChanged]);

  useEffect(() => {
    onDeleteResultRef.current = onDeleteResult;
  }, [onDeleteResult]);

  useEffect(() => {
    initialFilesRef.current = initialFiles;
  }, [initialFiles]);

  useEffect(() => {
    currentFileRef.current = currentFile;
  }, [currentFile]);

  const uploadedRequirementMap = useMemo(() => {
    const map = new Map();

    filterOfficialUploadedFiles(files).forEach((file) => {
      const key = normalizeRequirement(file.requirement);

      if (!key) return;

      if (!map.has(key)) {
        map.set(key, []);
      }

      map.get(key).push(file);
    });

    return map;
  }, [files]);

  const overallProgress = useMemo(() => {
    return calculateProgress(files, ALL_REQUIREMENTS);
  }, [files]);

  const majorProgress = useMemo(() => {
    return calculateMajorProgress(files);
  }, [files]);

  const completedRequirements = overallProgress.completed;
  const progressPercent = overallProgress.percent;

  useEffect(() => {
    if (!open) return undefined;

    const requestId = Date.now();
    latestRequestRef.current = requestId;

    let isMounted = true;

    async function loadFiles() {
      setLoadError("");
      setSaveError("");
      setIsSaving(false);

      const normalizedInitialFiles = filterOfficialUploadedFiles(
        Array.isArray(initialFilesRef.current) ? initialFilesRef.current : [],
      );

      const normalizedCurrentFile =
        currentFileRef.current && isOfficialNhoFile(currentFileRef.current)
          ? normalizeUploadedFile(currentFileRef.current)
          : null;

      setFiles(normalizedInitialFiles);
      setSelectedFile(normalizedCurrentFile || normalizedInitialFiles[0] || null);

      if (!effectiveCandidateId) {
        setLoadError(resolvingIdentity ? "" : identityError ||
          "Candidate Pipeline ID is unavailable. Saved files cannot be loaded yet.");
        setIsLoadingFiles(false);
        return;
      }

      setIsLoadingFiles(true);

      try {
        const response = await api.get(
          `/api/candidate-pipeline/${encodeURIComponent(effectiveCandidateId)}/nho/files`,
          {
            withCredentials: true,
            params: {
              /*
               * Pre-Employment File Uploads supports multiple files per
               * requirement. Request every physical file saved for the
               * candidate instead of the default one-current-file-per-
               * requirement response.
               */
              includeAllFiles: 1,
              _t: Date.now(),
            },
          },
        );

        if (!isMounted || latestRequestRef.current !== requestId) return;

        const apiFiles = filterOfficialUploadedFiles(
          getFilesFromApiPayload(response),
        );

        const finalFiles = dedupeFiles([...normalizedInitialFiles, ...apiFiles]);

        const selectedFromCurrent =
          normalizedCurrentFile &&
          finalFiles.find(
            (file) =>
              file.id === normalizedCurrentFile.id ||
              normalizeRequirement(file.requirement) ===
                normalizeRequirement(normalizedCurrentFile.requirement),
          );

        setFiles(finalFiles);
        setSelectedFile(selectedFromCurrent || finalFiles[0] || null);
      } catch (error) {
        if (!isMounted || latestRequestRef.current !== requestId) return;

        setLoadError(
          getApiErrorMessage(
            error,
            "Unable to load saved pre-employment files.",
          ),
        );
      } finally {
        if (isMounted && latestRequestRef.current === requestId) {
          setIsLoadingFiles(false);
        }
      }
    }

    loadFiles();

    return () => {
      isMounted = false;
    };
  }, [open, effectiveCandidateId, resolvingIdentity, identityError]);

  if (!open) return null;

  function handleUpload(requirement, filePayloads = []) {
    setFiles((previous) => {
      const nextFilesForRequirement = (Array.isArray(filePayloads)
        ? filePayloads
        : [filePayloads]
      ).map((filePayload) =>
        normalizeUploadedFile({
          ...filePayload,
          requirement,
        }),
      );

      const nextFiles = dedupeFiles([
        ...previous,
        ...nextFilesForRequirement,
      ]);

      setSelectedFile(nextFilesForRequirement[0] || nextFiles[0] || null);

      return nextFiles;
    });
  }

  function removeLocalFile(
    fileToRemove,
    responseFiles = null,
  ) {
    const id =
      cleanText(fileToRemove?.id);

    const identity =
      cleanText(
        fileToRemove?.storedPath ||
          fileToRemove?.filePath ||
          fileToRemove?.savedFileName ||
          fileToRemove?.filename ||
          fileToRemove?.fileUrl ||
          fileToRemove?.fileName,
      ).toLowerCase();

    const nextFromResponse =
      Array.isArray(responseFiles)
        ? dedupeFiles(responseFiles)
        : null;

    setFiles((previous) => {
      const next =
        nextFromResponse ||
        previous.filter((file) => {
          if (
            id &&
            cleanText(file?.id) ===
              id
          ) {
            return false;
          }

          const itemIdentity =
            cleanText(
              file?.storedPath ||
                file?.filePath ||
                file?.savedFileName ||
                file?.filename ||
                file?.fileUrl ||
                file?.fileName,
            ).toLowerCase();

          return (
            itemIdentity !==
            identity
          );
        });

      setSelectedFile(
        (current) => {
          const currentIdentity =
            cleanText(
              current?.storedPath ||
                current?.filePath ||
                current?.savedFileName ||
                current?.filename ||
                current?.fileUrl ||
                current?.fileName,
            ).toLowerCase();

          const currentRemoved =
            (id &&
              cleanText(current?.id) ===
                id) ||
            (identity &&
              currentIdentity ===
                identity);

          if (currentRemoved) {
            /*
             * Prefer another remaining file from the SAME requirement so the
             * preview does not jump to an unrelated requirement.
             */
            const sameRequirementFile =
              next.find(
                (candidateFile) =>
                  normalizeRequirement(
                    candidateFile.requirement,
                  ) ===
                  normalizeRequirement(
                    fileToRemove?.requirement,
                  ),
              );

            return (
              sameRequirementFile ||
              next[0] ||
              null
            );
          }

          /*
           * If the response replaced objects with freshly loaded versions,
           * keep the selected file only when it still exists.
           */
          if (current) {
            const stillExists =
              next.find(
                (candidateFile) => {
                  const candidateIdentity =
                    cleanText(
                      candidateFile?.storedPath ||
                        candidateFile?.filePath ||
                        candidateFile?.savedFileName ||
                        candidateFile?.filename ||
                        candidateFile?.fileUrl ||
                        candidateFile?.fileName,
                    ).toLowerCase();

                  return (
                    (cleanText(current?.id) &&
                      cleanText(candidateFile?.id) ===
                        cleanText(current?.id)) ||
                    (currentIdentity &&
                      candidateIdentity ===
                        currentIdentity)
                  );
                },
              );

            if (stillExists) {
              return stillExists;
            }
          }

          return (
            next[0] ||
            null
          );
        },
      );

      return next;
    });
  }

  function handleRemove(fileToRemove) {
    if (fileToRemove) setDeleteTarget(fileToRemove);
  }

  // The parent owns delete feedback when provided. A requirements save/stage
  // update can close this NHO modal before its local StatusModal can render.
  function reportDeleteResult(result) {
    if (typeof onDeleteResultRef.current === "function") {
      onDeleteResultRef.current(result);
      return;
    }
    setDeleteStatus({ open: true, ...result });
  }

  async function confirmDeleteFile() {
    const file = deleteTarget;
    if (!file || deletingFile) return;
    setDeleteTarget(null);

    if (file.rawFile) {
      removeLocalFile(file);
      reportDeleteResult({ type: "success", title: "File Removed", message: "The pending file was removed from the upload list." });
      return;
    }

    setDeletingFile(true);
    try {
      const identity = cleanText(file?.storedPath || file?.filePath || file?.savedFileName || file?.filename || file?.fileUrl || file?.fileName).toLowerCase();
      const response = await api.delete(
        `/api/candidate-pipeline/${encodeURIComponent(
          effectiveCandidateId,
        )}/nho/files/${encodeURIComponent(
          cleanText(file?.id) ||
            identity,
        )}`,
        {
          withCredentials: true,
          data: {
            fileIdentity:
              identity,
            storedPath:
              file?.storedPath ||
              "",
            filePath:
              file?.filePath ||
              "",
            savedFileName:
              file?.savedFileName ||
              file?.filename ||
              "",
            requirement:
              file?.requirement ||
              "",
          },
        },
      );

      const payload =
        response?.data ??
        response;

      if (payload?.success === false) {
        throw new Error(
          payload?.message ||
            "Unable to delete file.",
        );
      }

      /*
       * Always refresh the complete physical file list after a permanent
       * delete. The normal DELETE metadata response may come from an older
       * deployment or historical DB state that previously collapsed multiple
       * files under one requirement.
       */
      // DELETE already succeeded. A subsequent GET failure must not be
      // reported as "Delete Failed"; the DELETE response also includes the
      // authoritative remaining file list.
      let refreshedFiles = filterOfficialUploadedFiles(
        getFilesFromApiPayload(payload),
      );
      try {
        const refreshedResponse = await api.get(
          `/api/candidate-pipeline/${encodeURIComponent(effectiveCandidateId)}/nho/files`,
          {
            withCredentials: true,
            params: { includeAllFiles: 1, _t: Date.now() },
          },
        );
        refreshedFiles = filterOfficialUploadedFiles(
          getFilesFromApiPayload(refreshedResponse),
        );
      } catch (refreshError) {
        console.warn("NHO file was deleted but file-list refresh failed:", refreshError);
      }

      removeLocalFile(file, refreshedFiles);

      // Use the server's post-deletion file list and stage, not stale modal
      // props. Removing the fourth major document can reverse Onboarding.
      const remainingMajorProgress =
        getMajorProgressFromApiPayload(payload, refreshedFiles);
      const changedCandidate = getCandidateFromApiPayload(payload);
      const changedStage = getRoutedStageFromApiPayload(payload);
      // Show the outcome before informing parents, because synchronizing the
      // candidate stage can unmount this upload dialog immediately.
      reportDeleteResult({
        type: "success",
        title: "File Deleted",
        message: payload?.message || "The file was permanently deleted.",
      });

      try {
        onFilesChangedRef.current?.({
          files: refreshedFiles,
          majorProgress: remainingMajorProgress,
          candidate: changedCandidate,
          routedStage: changedStage,
        });
      } catch (syncError) {
        console.warn("NHO file deleted, but parent state synchronization failed:", syncError);
      }
      window.dispatchEvent(
        new CustomEvent("ta-pipeline-candidates-updated", {
          detail: {
            candidate: changedCandidate,
            files: refreshedFiles,
            majorProgress: remainingMajorProgress,
            routedStage: changedStage,
          },
        }),
      );
      window.dispatchEvent(
        new CustomEvent("ta-talent-pool-updated", {
          detail: {
            candidate: changedCandidate,
            files: refreshedFiles,
            majorProgress: remainingMajorProgress,
            routedStage: changedStage,
          },
        }),
      );

    } catch (error) {
      reportDeleteResult({ type: "error", title: "Delete Failed", message: getApiErrorMessage(error, "Unable to delete the physical file. No changes were made.") });
    } finally {
      setDeletingFile(false);
    }
  }

  function handleSelectFileForPreview(file) {
    setSelectedFile(file);
    setFileActionMode("actions");
  }

  async function saveUploadsToBackend() {
    const officialFiles = filterOfficialUploadedFiles(files);
    const currentOverallProgress = calculateProgress(officialFiles);
    const currentMajorProgress = calculateMajorProgress(officialFiles);

    const formData = new FormData();

    const filePayloads = officialFiles.map((file) => {
      const hasNewFile = isRawBrowserFile(file.rawFile);

      if (hasNewFile) {
        formData.append("nhoFiles", file.rawFile, file.fileName);
      }

      return {
        id: file.id,
        requirement: file.requirement,
        fileName: file.fileName,
        savedFileName: file.savedFileName,
        filename: file.filename,
        fileUrl: hasNewFile ? "" : file.fileUrl,
        filePath: file.filePath,
        storedPath: file.storedPath,
        fileType: file.fileType,
        fileSize: file.fileSize,
        uploadedAt: file.uploadedAt,
        uploadedBy: file.uploadedBy,
        applicantFolderName: file.applicantFolderName,
        hasNewFile,
      };
    });

    formData.append("filePayloads", JSON.stringify(filePayloads));

    formData.append("completed", String(currentOverallProgress.completed));
    formData.append("total", String(currentOverallProgress.total));
    formData.append("percent", String(currentOverallProgress.percent));

    formData.append("majorCompleted", String(currentMajorProgress.completed));
    formData.append("majorTotal", String(currentMajorProgress.total));
    formData.append("majorPercent", String(currentMajorProgress.percent));
    formData.append("majorComplete", String(currentMajorProgress.isComplete));

    formData.append("previousEmploymentEnabled", "true");

    const response = await api.post(
      `/api/candidate-pipeline/${encodeURIComponent(effectiveCandidateId)}/nho/files`,
      formData,
      {
        withCredentials: true,
        headers: {
          "Content-Type": "multipart/form-data",
        },
      },
    );

    return response?.data;
  }

  async function handleSaveUploads() {
    setSaveError("");

    try {
      setIsSaving(true);

      const officialFiles = filterOfficialUploadedFiles(files);

      if (effectiveCandidateId) {
        const response = await saveUploadsToBackend();

        if (!response?.success) {
          throw new Error(response?.message || "Failed to save uploads.");
        }

        const responseFiles = getFilesFromApiPayload(response);
        const savedFiles = responseFiles.length
          ? filterOfficialUploadedFiles(responseFiles)
          : officialFiles;

        const savedProgress = calculateProgress(savedFiles);
        const savedMajorProgress =
          getMajorProgressFromApiPayload(response, savedFiles) ||
          calculateMajorProgress(savedFiles);

        const routedStage = getRoutedStageFromApiPayload(response);

        onSaveRef.current?.({
          files: savedFiles,

          completed:
            response?.data?.progress?.completed ?? savedProgress.completed,
          total: response?.data?.progress?.total ?? savedProgress.total,
          percent: response?.data?.progress?.percent ?? savedProgress.percent,

          majorCompleted:
            response?.data?.majorProgress?.completed ??
            savedMajorProgress.completed,
          majorTotal:
            response?.data?.majorProgress?.total ?? savedMajorProgress.total,
          majorPercent:
            response?.data?.majorProgress?.percent ??
            savedMajorProgress.percent,
          majorProgress: savedMajorProgress,

          routedStage,
          previousEmploymentEnabled: true,
          candidate: getCandidateFromApiPayload(response),
          response,
        });

        window.dispatchEvent(
          new CustomEvent("ta-pipeline-candidates-updated", {
            detail: {
              candidate: getCandidateFromApiPayload(response),
              files: savedFiles,
              majorProgress: savedMajorProgress,
              routedStage,
            },
          }),
        );

        window.dispatchEvent(
          new CustomEvent("ta-talent-pool-updated", {
            detail: {
              candidate: getCandidateFromApiPayload(response),
              files: savedFiles,
              majorProgress: savedMajorProgress,
              routedStage,
            },
          }),
        );

        onClose?.();
        return;
      }

      if (publicId) {
        throw new Error(identityError ||
          "Candidate Pipeline record has not finished loading. Please retry.");
      }
      const progress = calculateProgress(officialFiles);
      const fallbackMajorProgress = calculateMajorProgress(officialFiles);

      onSaveRef.current?.({
        files: officialFiles,
        completed: progress.completed,
        total: progress.total,
        percent: progress.percent,
        majorCompleted: fallbackMajorProgress.completed,
        majorTotal: fallbackMajorProgress.total,
        majorPercent: fallbackMajorProgress.percent,
        majorProgress: fallbackMajorProgress,
        previousEmploymentEnabled: true,
      });

      onClose?.();
    } catch (error) {
      setSaveError(getApiErrorMessage(error, "Failed to save uploads."));
    } finally {
      setIsSaving(false);
    }
  }

  const busy = isSaving || deletingFile;

  const footer = (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="min-w-0 text-xs font-bold leading-5 text-sibs-tertiary-5">
        {majorProgress.completed} of {majorProgress.total} major requirements submitted. {completedRequirements} of {ALL_REQUIREMENTS.length} total requirements submitted.
      </p>

      <div className="flex shrink-0 flex-col-reverse gap-2 sm:flex-row">
        <CandidateModalSecondaryButton
          type="button"
          disabled={busy}
          onClick={onClose}
        >
          Cancel
        </CandidateModalSecondaryButton>

        <CandidateModalPrimaryButton
          type="button"
          disabled={busy || isLoadingFiles || resolvingIdentity || !effectiveCandidateId}
          onClick={handleSaveUploads}
          className="min-w-[132px]"
        >
          {isSaving && <Loader2 size={15} className="animate-spin" />}
          {isSaving ? "Saving..." : "Save Uploads"}
        </CandidateModalPrimaryButton>
      </div>
    </div>
  );

  return (
    <>
      <CandidatePipelineModalShell
        open={open}
        icon={UploadCloud}
        title="Pre-Employment Requirements"
        subtitle="Upload, review, and monitor candidate pre-employment requirements."
        badge="NHO Files"
        onClose={onClose}
        closeDisabled={busy}
        suspendFocusTrap={Boolean(fileActionMode || deleteTarget || deleteStatus.open)}
        maxWidth="max-w-6xl"
        zIndex="z-[10010]"
        footer={footer}
      >
        <div className={busy ? "pointer-events-none opacity-70" : ""}>
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
            <div className="min-w-0 space-y-5">
              <section className="rounded-[10px] border border-sibs-border bg-white p-5 shadow-sm">
                <CandidateModalSummary
                  candidate={{
                    name: candidateName,
                    email: candidateEmail,
                    candidateId: effectiveCandidateId,
                    currentStage: "For NHO",
                  }}
                  stage="For NHO"
                  showAssignment={false}
                />

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <span className={`rounded-full px-3 py-1 text-[10px] font-extrabold ${majorProgress.isComplete ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>
                    {majorProgress.completed} / {majorProgress.total} Major
                  </span>
                  <span className="rounded-full bg-blue-50 px-3 py-1 text-[10px] font-extrabold text-sibs-navy">
                    {completedRequirements} / {ALL_REQUIREMENTS.length} Total
                  </span>
                </div>

                <div className="mt-5">
                  <div className="mb-2 flex items-center justify-between text-xs font-extrabold uppercase tracking-wide text-sibs-navy">
                    <span>Major Completion</span>
                    <span>{majorProgress.percent}%</span>
                  </div>

                  <div className="h-3 overflow-hidden rounded-full bg-sibs-surface">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        majorProgress.isComplete
                          ? "bg-emerald-600"
                          : "bg-sibs-navy"
                      }`}
                      style={{ width: `${majorProgress.percent}%` }}
                    />
                  </div>

                  <div className="mb-2 mt-4 flex items-center justify-between text-xs font-extrabold uppercase tracking-wide text-sibs-navy">
                    <span>Total Completion</span>
                    <span>{progressPercent}%</span>
                  </div>

                  <div className="h-2 overflow-hidden rounded-full bg-sibs-surface">
                    <div
                      className="h-full rounded-full bg-sibs-navy/70 transition-all duration-300"
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>
                </div>

                {!majorProgress.isComplete && (
                  <div className="mt-4 rounded-[10px] border border-amber-100 bg-amber-50 px-4 py-3 text-sm font-bold leading-6 text-amber-700">
                    {stayOnNhoPage ? (
                      <>
                        Fewer than 4 major requirements have been submitted. After saving,
                        this candidate remains visible in{" "}
                        <span className="font-extrabold">NHO Management</span>{" "}
                        with incomplete requirements for follow-up.
                      </>
                    ) : (
                      <>
                        Candidate has fewer than 4 major requirements. After saving,
                        this candidate should stay under{" "}
                        <span className="font-extrabold">
                          For Onboarding - Incomplete Requirements
                        </span>{" "}
                        for Talent Pool follow-up.
                      </>
                    )}
                  </div>
                )}

                {majorProgress.isComplete && (
                  <div className="mt-4 rounded-[10px] border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm font-bold leading-6 text-emerald-700">
                    {stayOnNhoPage
                      ? "All 4 major requirements are submitted. Save the files to retain the candidate in NHO Management for review. Onboarding requires a separate authorized action."
                      : "Candidate completed the 4 major requirements. After saving, this candidate can proceed to Onboarding."}
                  </div>
                )}

                {(isLoadingFiles || resolvingIdentity) && (
                  <div className="mt-4 flex items-center gap-2 rounded-[10px] border border-blue-100 bg-blue-50 px-4 py-3 text-sm font-bold text-blue-700">
                    <Loader2 size={16} className="animate-spin" />
                    Loading saved official files from backend...
                  </div>
                )}

                {loadError && (
                  <div className="mt-4 rounded-[10px] border border-amber-100 bg-amber-50 px-4 py-3 text-sm font-bold leading-6 text-amber-700">
                    {loadError}
                  </div>
                )}

                {saveError && (
                  <div className="mt-4 rounded-[10px] border border-red-100 bg-red-50 px-4 py-3 text-sm font-bold leading-6 text-red-600">
                    {saveError}
                  </div>
                )}

                {!effectiveCandidateId && !resolvingIdentity && (
                  <div className="mt-4 rounded-[10px] border border-amber-100 bg-amber-50 px-4 py-3 text-sm font-bold leading-6 text-amber-700">
                    {identityError || "Candidate Pipeline ID is unavailable. Please try opening the linked Pipeline record again."}
                  </div>
                )}
              </section>

              <section className="rounded-[10px] border border-sibs-border bg-white p-5 shadow-sm">
                <h3 className="sibs-modal-section-title text-sibs-navy">
                  Pre-Employment Requirements
                </h3>

                <div className="mt-5 space-y-6">
                  {PRE_EMPLOYMENT_REQUIREMENT_GROUPS.map((group) => {
                    const groupCompleted = group.requirements.filter(
                      (requirement) =>
                        uploadedRequirementMap.has(
                          normalizeRequirement(requirement),
                        ),
                    ).length;

                    return (
                      <div
                        key={group.id}
                        className="border-t border-sibs-border pt-5 first:border-t-0 first:pt-0"
                      >
                        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex min-w-0 items-center gap-3">
                            <h4 className="font-heading text-sm 2xl:text-base font-bold text-sibs-navy">
                              {group.title}
                            </h4>

                            <span className="rounded-full bg-sibs-surface px-3 py-1 text-xs font-extrabold text-sibs-navy">
                              {groupCompleted} / {group.requirements.length}
                            </span>
                          </div>

                          {group.id === "major" && (
                            <span
                              className={`inline-flex w-fit rounded-full px-3 py-1 text-xs font-extrabold ${
                                groupCompleted >= group.requirements.length
                                  ? "bg-emerald-50 text-emerald-700"
                                  : "bg-amber-50 text-amber-700"
                              }`}
                            >
                              Required before Onboarding
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                          {group.requirements.map((requirement) => {
                            const uploadedFiles =
                              uploadedRequirementMap.get(
                                normalizeRequirement(requirement),
                              ) || [];

                            return (
                              <RequirementCard
                                key={requirement}
                                requirement={requirement}
                                uploadedFiles={uploadedFiles}
                                disabled={isSaving || deletingFile || isLoadingFiles || resolvingIdentity || !effectiveCandidateId}
                                onUpload={handleUpload}
                                onSelect={handleSelectFileForPreview}
                                onValidationError={setSaveError}
                              />
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}

                  <UploadedFilesList
                    files={files}
                    disabled={isSaving || deletingFile || isLoadingFiles || resolvingIdentity || !effectiveCandidateId}
                    onSelect={handleSelectFileForPreview}
                  />
                </div>
              </section>
            </div>

            <aside className="xl:sticky xl:top-0 xl:self-start">
              <FilePreviewPanel
                key={selectedFile ? `${selectedFile.id}-${selectedFile.fileName}` : "no-file"}
                file={selectedFile}
                disabled={busy || isLoadingFiles || resolvingIdentity || !effectiveCandidateId}
                onRemove={handleRemove}
                mode={fileActionMode}
                onModeChange={setFileActionMode}
              />
            </aside>
          </div>
        </div>
      </CandidatePipelineModalShell>

          <StatusModal open={Boolean(deleteTarget)} type="confirm" title="Delete File?" message={deleteTarget?.rawFile ? `Remove ${deleteTarget.fileName || "the selected document"} from the pending uploads?` : `This will permanently remove ${deleteTarget?.fileName || deleteTarget?.savedFileName || "the selected document"} from the Candidate Pipeline server folder. This action cannot be undone.`} confirmLabel={deleteTarget?.rawFile ? "Remove File" : "Delete Permanently"} cancelLabel="Cancel" confirmTone="brand" variant="center" design="panel" subtitle="Pre-Employment Requirements" notice={deleteTarget?.rawFile ? "This file has not been saved to the server." : "Deleting a file permanently removes it from the candidate's server folder. Review the selected file before continuing."} onConfirm={confirmDeleteFile} onCancel={() => setDeleteTarget(null)} lockScroll={false} />
      <StatusModal
        open={deleteStatus.open}
        type={deleteStatus.type}
        title={deleteStatus.title}
        subtitle="Pre-Employment Requirements"
        message={deleteStatus.message}
        design="panel"
        onClose={() => setDeleteStatus((value) => ({ ...value, open: false }))}
        lockScroll={false}
      />
    </>
  );
}
