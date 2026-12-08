import "./sibs-data-loader.css";

/**
 * Shared, indeterminate data loader. Use for explicit loading states only.
 * Keep skeletons, button spinners and existing content during background refreshes.
 */
export default function SiBSDataLoader({
  title = "Loading data…",
  description,
  note,
  variant = "default",
  className = "",
}) {
  const mode = ["default", "compact", "inline"].includes(variant) ? variant : "default";
  return (
    <div className={`sibs-data-loader sibs-data-loader--${mode} ${className}`.trim()}
      role="status" aria-live="polite" aria-atomic="true">
      <div className="sibs-data-loader__mark" aria-hidden="true">
        <div className="sibs-data-loader__ring" />
        <img src="/sibs-hris-icon-192.png" alt="" width={56} height={56} draggable={false} />
      </div>
      <div className="sibs-data-loader__copy">
        <strong className="sibs-data-loader__title">{title}</strong>
        {description && <span className="sibs-data-loader__description">{description}</span>}
        {note && <span className="sibs-data-loader__note">{note}</span>}
      </div>
    </div>
  );
}
