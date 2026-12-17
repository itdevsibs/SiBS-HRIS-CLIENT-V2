import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import DirectoryAvatarCircle from "@/components/ui/DirectoryAvatarCircle";

export default function ContractEmployeeAvatar({ employee, size = "md", allowRowClick = false }) {
  const employeeName = String(employee?.employeeName || "").trim();
  const profilePictureUrl = String(employee?.profilePictureUrl || "").trim();
  const [failedImageUrl, setFailedImageUrl] = useState("");
  const [previewVisible, setPreviewVisible] = useState(false);
  const [previewPosition, setPreviewPosition] = useState(null);
  const avatarRef = useRef(null);

  const [surname, givenName = ""] = employeeName.split(",", 2);
  const firstName = givenName.trim().split(/\s+/).filter(Boolean)[0] || "";
  const initials = `${firstName[0] || surname[0] || "E"}${surname[0] || ""}`.toUpperCase();
  const canShowImage = Boolean(profilePictureUrl) && failedImageUrl !== profilePictureUrl;

  const updatePreviewPosition = () => {
    if (!avatarRef.current || typeof window === "undefined") return;
    const bounds = avatarRef.current.getBoundingClientRect();
    const previewHeight = 176;
    const gap = 12;
    const placeBelow = bounds.top < previewHeight + gap;
    setPreviewPosition({
      left: bounds.left + bounds.width / 2,
      top: placeBelow ? bounds.bottom + gap : bounds.top - gap,
      placeBelow,
    });
  };

  useEffect(() => {
    if (!previewVisible) return undefined;
    window.addEventListener("resize", updatePreviewPosition);
    window.addEventListener("scroll", updatePreviewPosition, true);
    return () => {
      window.removeEventListener("resize", updatePreviewPosition);
      window.removeEventListener("scroll", updatePreviewPosition, true);
    };
  }, [previewVisible]);

  const avatar = (preview = false) => (
    <DirectoryAvatarCircle name={employeeName} initials={initials} size={preview ? "preview" : size}>
      {canShowImage && (
        <img
          src={profilePictureUrl}
          alt=""
          loading={preview ? "eager" : "lazy"}
          className="absolute inset-0 h-full w-full object-cover"
          onError={() => setFailedImageUrl(profilePictureUrl)}
        />
      )}
    </DirectoryAvatarCircle>
  );

  return (
    <>
      <span
        ref={avatarRef}
        className="relative inline-flex shrink-0 outline-none"
        tabIndex={allowRowClick ? -1 : 0}
        aria-label={`${employeeName || "Employee"} profile picture`}
        onMouseEnter={() => { updatePreviewPosition(); setPreviewVisible(true); }}
        onMouseLeave={() => setPreviewVisible(false)}
        onFocus={() => { updatePreviewPosition(); setPreviewVisible(true); }}
        onBlur={() => setPreviewVisible(false)}
        onClick={allowRowClick ? undefined : (event) => event.stopPropagation()}
        onKeyDown={allowRowClick ? undefined : (event) => event.stopPropagation()}
      >
        {avatar()}
      </span>
      {previewVisible && previewPosition && typeof document !== "undefined"
        ? createPortal(
            <span
              className="employee-avatar-preview pointer-events-none fixed z-[9999] rounded-2xl border border-sibs-border bg-white p-2 shadow-[0_18px_45px_rgba(4,44,81,0.22)]"
              style={{
                left: previewPosition.left,
                top: previewPosition.top,
                transform: previewPosition.placeBelow ? "translate(-50%, 0)" : "translate(-50%, -100%)",
              }}
              aria-hidden="true"
            >
              {avatar(true)}
            </span>,
            document.body,
          )
        : null}
    </>
  );
}


