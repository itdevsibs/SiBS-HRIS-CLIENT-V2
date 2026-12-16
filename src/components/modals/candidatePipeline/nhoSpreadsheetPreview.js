// Read-only, local OOXML preview. Do not evaluate formulas, macros or external links.
const MAX_SHEETS = 12;
const MAX_ROWS = 100;
const MAX_COLUMNS = 30;
const MAX_IMAGES = 6;
const MAX_ENTRY = 8 * 1024 * 1024;
const MAX_EXPANDED = 40 * 1024 * 1024;

const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const children = (node, name) => Array.from(node?.children || []).filter((n) => n.localName === name);
const child = (node, name) => children(node, name)[0];
const descendants = (node, name) => Array.from(node?.getElementsByTagNameNS("*", name) || []);
const text = (node) => node?.textContent || "";
const relationshipId = (node, name = "id") =>
  Array.from(node?.attributes || []).find((a) => a.localName === name && a.namespaceURI?.endsWith("/relationships"))?.value;

function resolvePart(owner, target) {
  if (!target || /[\\?#:]|^\/\//.test(target)) return "";
  const parts = target.startsWith("/") ? [] : owner.split("/").slice(0, -1);
  for (const part of target.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") {
      if (!parts.length) return "";
      parts.pop();
    } else {
      parts.push(part);
    }
  }
  return parts.join("/");
}

function relationshipPart(owner) {
  const parts = owner.split("/");
  const file = parts.pop();
  return [...parts, "_rels", `${file}.rels`].join("/");
}

function columnNumber(letters) {
  return [...letters].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
}
function columnLabel(n) {
  let label = "";
  while (n > 0) { n--; label = String.fromCharCode(65 + n % 26) + label; n = Math.floor(n / 26); }
  return label;
}
function cellPosition(reference) {
  const match = /^([A-Z]{1,3})([1-9]\d*)$/i.exec(reference || "");
  return match ? [Number(match[2]), columnNumber(match[1].toUpperCase())] : null;
}
function richText(node) {
  return Array.from(node?.children || []).filter((n) => n.localName === "t" || n.localName === "r")
    .map((n) => n.localName === "t" ? text(n) : text(child(n, "t"))).join("");
}
function displayValue(cell, shared) {
  const type = cell.getAttribute("t");
  const value = text(child(cell, "v"));
  if (type === "s") return shared[Number(value)] ?? "";
  if (type === "inlineStr") return richText(child(cell, "is"));
  if (type === "b") return value === "1" ? "TRUE" : "FALSE";
  if (value !== "") return value;
  const formula = child(cell, "f");
  return formula ? `=${text(formula)} (no cached result)` : "";
}
function frame(body) {
  return `<!doctype html><html><head><meta charset="utf-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <style>
    *{box-sizing:border-box}body{margin:0;padding:10px;background:#fff;color:#17324a;font:12px Arial,sans-serif}
    table{border-collapse:collapse;min-width:100%;width:max-content;background:white}
    th,td{border:1px solid #dbe4eb;padding:7px 9px;min-width:76px;max-width:260px;vertical-align:top;white-space:pre-wrap;overflow-wrap:anywhere}
    th{background:#eef5f8;color:#31516b;font-weight:700;text-align:center}
    th.row{min-width:34px;width:34px;position:sticky;left:0}thead th{position:sticky;top:0}
    .corner{min-width:34px;left:0;z-index:2}.sheet{overflow:auto;max-width:100%}
    .notice{margin:8px 0;color:#526477;line-height:1.5}
    figure{margin:10px 0;padding:8px;border:1px solid #dbe4eb;border-radius:6px}
    img{display:block;max-width:100%;height:auto;margin:auto}figcaption{margin-bottom:6px;color:#526477}
  </style></head><body>${body}</body></html>`;
}

export async function renderNhoSpreadsheetPreview(blob) {
  const { default: JSZip } = await import("jszip");
  if (!blob || !blob.size || blob.size > 25 * 1024 * 1024) throw new Error("Invalid Excel file size.");
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  let expanded = 0;
  async function readPart(path, mode = "string") {
    const entry = zip.file(path);
    if (!entry) return null;
    // JSZip 3.10.x exposes the declared expanded size on the loaded entry.
    const size = entry._data?.uncompressedSize;
    if (!Number.isSafeInteger(size) || size < 0 || size > MAX_ENTRY || expanded + size > MAX_EXPANDED) {
      throw new Error("This workbook exceeds the safe preview size. Download the original file to open it.");
    }
    expanded += size;
    return entry.async(mode);
  }
  async function xml(path) {
    const source = await readPart(path);
    if (source == null) return null;
    if (/<!DOCTYPE|<!ENTITY/i.test(source)) throw new Error("Unsupported workbook XML.");
    const doc = new DOMParser().parseFromString(source, "application/xml");
    if (descendants(doc, "parsererror").length || doc.documentElement?.localName === "parsererror") {
      throw new Error("The workbook contains invalid XML.");
    }
    return doc.documentElement;
  }
  async function relationships(owner) {
    const root = await xml(relationshipPart(owner));
    const map = new Map();
    for (const rel of children(root, "Relationship")) {
      if (rel.getAttribute("TargetMode")?.toLowerCase() === "external") continue;
      const path = resolvePart(owner, rel.getAttribute("Target"));
      if (path) map.set(rel.getAttribute("Id"), { path, type: rel.getAttribute("Type") || "" });
    }
    return map;
  }
  const workbookPath = "xl/workbook.xml";
  const workbook = await xml(workbookPath);
  if (workbook?.localName !== "workbook") throw new Error("This file is not a readable XLSX workbook.");
  const workbookRels = await relationships(workbookPath);
  const sharedPath = Array.from(workbookRels.values()).find((r) => r.type.endsWith("/sharedStrings"))?.path;
  const sharedRoot = sharedPath ? await xml(sharedPath) : null;
  const shared = children(sharedRoot, "si").map(richText);
  const sheets = children(child(workbook, "sheets"), "sheet").filter((sheet) =>
    !["hidden", "veryHidden"].includes(sheet.getAttribute("state")) &&
    workbookRels.get(relationshipId(sheet))?.type.endsWith("/worksheet"));
  if (!sheets.length) throw new Error("No visible worksheets are available in this workbook.");

  const previews = [];
  for (const sheet of sheets.slice(0, MAX_SHEETS)) {
    const name = sheet.getAttribute("name") || "Worksheet";
    const path = workbookRels.get(relationshipId(sheet)).path;
    const root = await xml(path);
    if (root?.localName !== "worksheet") continue;
    const cells = new Map();
    let maxRow = 0, maxCol = 0, truncated = false, previousRow = 0, textBudget = 200000;
    for (const row of children(child(root, "sheetData"), "row")) {
      const rowNum = Number(row.getAttribute("r")) || previousRow + 1;
      previousRow = rowNum;
      let nextCol = 1;
      for (const cell of children(row, "c")) {
        const [r, c] = cellPosition(cell.getAttribute("r")) || [rowNum, nextCol];
        nextCol = c + 1;
        const value = displayValue(cell, shared);
        if (!value) continue;
        if (r > MAX_ROWS || c > MAX_COLUMNS) { truncated = true; continue; }
        maxRow = Math.max(maxRow, r); maxCol = Math.max(maxCol, c);
        const display = value.slice(0, Math.min(4000, textBudget));
        textBudget -= display.length;
        if (display) cells.set(`${r}:${c}`, display);
        if (display.length < value.length) truncated = true;
      }
    }
    const merges = new Map(), covered = new Set();
    const mergeCells = children(child(root, "mergeCells"), "mergeCell");
    if (mergeCells.length > 3000) truncated = true;
    for (const merge of mergeCells.slice(0, 3000)) {
      const [a, b] = (merge.getAttribute("ref") || "").split(":").map(cellPosition);
      if (!a || !b || !cells.has(`${a[0]}:${a[1]}`) || a[0] > MAX_ROWS || a[1] > MAX_COLUMNS) continue;
      const r2 = Math.min(b[0], MAX_ROWS), c2 = Math.min(b[1], MAX_COLUMNS);
      if (r2 < a[0] || c2 < a[1]) continue;
      if (b[0] > MAX_ROWS || b[1] > MAX_COLUMNS) truncated = true;
      maxRow = Math.max(maxRow, r2); maxCol = Math.max(maxCol, c2);
      merges.set(`${a[0]}:${a[1]}`, [r2-a[0]+1,c2-a[1]+1]);
      for (let r=a[0];r<=r2;r++) for (let c=a[1];c<=c2;c++) if (r!==a[0] || c!==a[1]) covered.add(`${r}:${c}`);
    }
    let grid = "";
    if (maxRow && maxCol) {
      const header = Array.from({length:maxCol}, (_,i)=>`<th scope="col">${columnLabel(i+1)}</th>`).join("");
      const rows = [];
      for (let r=1;r<=maxRow;r++) {
        const values = [];
        for (let c=1;c<=maxCol;c++) {
          const key = `${r}:${c}`;
          if (covered.has(key)) continue;
          const span = merges.get(key);
          values.push(`<td${span ? ` rowspan="${span[0]}" colspan="${span[1]}"` : ""}>${escapeHtml(cells.get(key) || "")}</td>`);
        }
        rows.push(`<tr><th class="row" scope="row">${r}</th>${values.join("")}</tr>`);
      }
      grid = `<div class="sheet"><table><thead><tr><th class="corner"></th>${header}</tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
    }
    const images = [];
    const drawings = children(root, "drawing");
    if (drawings.length) {
      const sheetRels = await relationships(path);
      for (const drawing of drawings) {
        const drawingRel = sheetRels.get(relationshipId(drawing));
        if (!drawingRel?.type.endsWith("/drawing")) continue;
        const drawingRoot = await xml(drawingRel.path);
        const drawingRels = await relationships(drawingRel.path);
        for (const anchor of Array.from(drawingRoot?.children || [])) {
          for (const pic of descendants(anchor, "pic")) {
            if (images.length >= MAX_IMAGES) { truncated = true; break; }
            const blip = descendants(pic, "blip")[0];
            const imageRel = drawingRels.get(relationshipId(blip, "embed"));
            if (!imageRel?.type.endsWith("/image")) continue;
            const ext = imageRel.path.split(".").pop().toLowerCase();
            const mime = ({png:"image/png",jpg:"image/jpeg",jpeg:"image/jpeg",gif:"image/gif",webp:"image/webp"})[ext];
            if (!mime) continue;
            const data = await readPart(imageRel.path, "base64");
            if (!data) continue;
            const from = child(anchor,"from");
            const col = Number(text(child(from,"col"))), row = Number(text(child(from,"row")));
            const position = from && col >= 0 && col < 16384 && row >= 0 && row < 1048576 ? ` · ${columnLabel(col+1)}${row+1}` : "";
            images.push(`<figure><figcaption>Embedded image ${images.length+1}${position}</figcaption><img alt="Embedded worksheet image ${images.length+1}" src="data:${mime};base64,${data}"></figure>`);
          }
        }
      }
    }
    const notes = [
      truncated ? `Preview limited to ${MAX_ROWS} rows, ${MAX_COLUMNS} columns and ${MAX_IMAGES} images per worksheet; some content may be omitted or shortened.` : "",
      sheets.length > MAX_SHEETS ? `Showing the first ${MAX_SHEETS} visible worksheets.` : "",
      "Read-only preview. Excel formatting and floating image placement may differ; download the original for the complete workbook.",
    ].filter(Boolean).map((note)=>`<p class="notice">${escapeHtml(note)}</p>`).join("");
    // Put images first for image-based requirements, while keeping the worksheet grid available.
    const body = `${images.join("")}${grid || (!images.length ? '<p class="notice">No cell values or supported embedded images to display.</p>' : "")}${notes}`;
    previews.push({ name, html: frame(body) });
  }
  if (!previews.length) throw new Error("No readable worksheets were found.");
  return previews;
}
