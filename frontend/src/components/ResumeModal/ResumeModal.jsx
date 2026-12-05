import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { m, AnimatePresence } from "framer-motion";
import { useModalLock } from "../../hooks/useModalLock";
import { modalBackdropVariants, modalContentVariants } from "../../utils/motionVariants";
import { FaExternalLinkAlt, FaFileDownload, FaTimes } from "react-icons/fa";
import { aboutInfo, resumeVersions } from "../../data/experience";
import { getAssetPath } from "../../utils/paths";

export default function ResumeModal({ isOpen, onClose, initialVersion = "classic" }) {
  useModalLock(isOpen, onClose);

  const versions = useMemo(
    () => aboutInfo.resumes || resumeVersions,
    [],
  );
  const [activeId, setActiveId] = useState(initialVersion);
  const active = versions.find((v) => v.id === activeId) || versions[0];
  const resumePath = getAssetPath(active?.url || aboutInfo.resumeUrl);

  const [embedSrc, setEmbedSrc] = useState("");
  const [loadState, setLoadState] = useState("idle"); // idle | loading | ready | error

  useEffect(() => {
    if (isOpen) setActiveId(initialVersion);
  }, [isOpen, initialVersion]);

  // Fetch the PDF as a blob so the iframe is never a navigation the PWA SW can
  // rewrite to index.html (which is X-Frame-Options: DENY and blanked the viewer).
  useEffect(() => {
    if (!isOpen || !resumePath) {
      setEmbedSrc("");
      setLoadState("idle");
      return undefined;
    }

    let cancelled = false;
    let objectUrl = "";
    setLoadState("loading");
    setEmbedSrc("");

    (async () => {
      try {
        const response = await fetch(resumePath, { cache: "no-cache" });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const blob = await response.blob();
        if (!blob.type.includes("pdf") && blob.size < 1024) {
          throw new Error("Response was not a PDF");
        }
        objectUrl = URL.createObjectURL(
          blob.type.includes("pdf") ? blob : new Blob([blob], { type: "application/pdf" }),
        );
        if (cancelled) {
          URL.revokeObjectURL(objectUrl);
          return;
        }
        setEmbedSrc(`${objectUrl}#toolbar=0&navpanes=0&scrollbar=0&view=FitH`);
        setLoadState("ready");
      } catch {
        if (!cancelled) {
          setEmbedSrc("");
          setLoadState("error");
        }
      }
    })();

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [isOpen, resumePath]);

  const handleClose = (event) => {
    event?.preventDefault?.();
    event?.stopPropagation?.();
    onClose?.();
  };

  if (typeof document === "undefined") return null;

  const iframeMinHeight =
    active?.id === "latex"
      ? "min-h-[min(2800px,360vh)] h-[2800px] md:h-[3000px]"
      : "min-h-[min(1600px,220vh)] h-[1600px] md:h-[1700px]";

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-100 flex items-center justify-center p-3 sm:p-5 md:p-6 gpu-layer cursor-none">
          <m.div
            variants={modalBackdropVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            onClick={handleClose}
            className="absolute inset-0 bg-black/60 backdrop-blur-sm cursor-none"
          />

          <m.div
            variants={modalContentVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            onClick={(event) => event.stopPropagation()}
            className="relative w-full max-w-5xl xl:max-w-6xl h-[min(92vh,920px)] bg-surface border-4 border-outline shadow-[8px_8px_0px_0px_var(--shadow-color)] flex flex-col z-10 overflow-hidden paint-isolate cursor-none"
            data-lenis-prevent
            role="dialog"
            aria-modal="true"
            aria-labelledby="resume-viewer-title"
          >
            <div className="relative z-30 shrink-0 bg-primary-container text-on-primary-container border-b-4 border-outline px-3 sm:px-4 py-3 flex flex-col gap-3 cursor-none">
              <div className="flex items-center justify-between gap-3">
                <span
                  id="resume-viewer-title"
                  className="font-headline-md text-sm md:text-base  tracking-wider truncate pointer-events-none"
                >
                  DOCUMENT_VIEWER.EXE // {active?.label?.toUpperCase() || "RESUME"}.PDF
                </span>
                <div className="flex items-center gap-2 shrink-0 relative z-40">
                  <a
                    href={resumePath}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Open ${active?.label} resume in a new tab`}
                    className="bg-surface text-on-surface border-2 border-outline px-3 py-1.5 font-label-bold text-xs  flex items-center gap-2 shadow-[2px_2px_0px_0px_var(--shadow-color)] hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-none transition-all cursor-none"
                  >
                    <FaExternalLinkAlt />
                    <span className="hidden sm:inline">Open</span>
                  </a>
                  <a
                    href={resumePath}
                    download={active?.downloadName || "Aryan_Dani_Resume.pdf"}
                    aria-label={`Download ${active?.label} resume PDF`}
                    className="bg-surface text-on-surface border-2 border-outline px-3 py-1.5 font-label-bold text-xs  flex items-center gap-2 shadow-[2px_2px_0px_0px_var(--shadow-color)] hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-none transition-all cursor-none"
                  >
                    <FaFileDownload />
                    <span className="hidden sm:inline">Download</span>
                  </a>
                  <button
                    type="button"
                    onClick={handleClose}
                    className="relative z-50 bg-error text-on-error border-2 border-outline min-w-9 min-h-9 p-1.5 hover:bg-red-600 transition-colors flex items-center justify-center cursor-none"
                    aria-label="Close viewer"
                  >
                    <FaTimes className="text-sm pointer-events-none" />
                  </button>
                </div>
              </div>

              <div
                className="flex flex-wrap gap-2"
                role="tablist"
                aria-label="Resume version"
                onKeyDown={(e) => {
                  if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
                  e.preventDefault();
                  const currentIdx = versions.findIndex((v) => v.id === active?.id);
                  const step = e.key === "ArrowRight" ? 1 : -1;
                  const next = versions[(currentIdx + step + versions.length) % versions.length];
                  if (next) {
                    setActiveId(next.id);
                    document.getElementById(`resume-tab-${next.id}`)?.focus();
                  }
                }}
              >
                {versions.map((version) => {
                  const selected = version.id === active?.id;
                  return (
                    <button
                      key={version.id}
                      id={`resume-tab-${version.id}`}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      aria-controls="resume-tabpanel"
                      tabIndex={selected ? 0 : -1}
                      onClick={() => setActiveId(version.id)}
                      className={`border-2 border-outline px-3 py-1.5 font-label-bold text-xs  transition-all cursor-none ${
                        selected
                          ? "bg-on-primary-container text-primary-container shadow-none translate-x-[1px] translate-y-[1px]"
                          : "bg-surface text-on-surface shadow-[2px_2px_0px_0px_var(--shadow-color)] hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-none"
                      }`}
                    >
                      {version.label}
                      <span className="ml-2 opacity-60 normal-case tracking-normal hidden sm:inline">
                        {version.blurb}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div
              id="resume-tabpanel"
              role="tabpanel"
              aria-labelledby={`resume-tab-${active?.id}`}
              className="relative z-0 grow w-full min-h-0 overflow-y-auto overscroll-contain bg-surface-variant cursor-none no-scrollbar"
              data-lenis-prevent
            >
              {loadState === "loading" && (
                <div className="flex items-center justify-center min-h-[min(70vh,640px)] font-label-bold text-sm  tracking-wider text-on-surface">
                  Loading {active?.label || "resume"}…
                </div>
              )}

              {loadState === "error" && (
                <div className="flex flex-col items-center justify-center gap-4 min-h-[min(70vh,640px)] px-6 text-center">
                  <p className="font-label-bold text-sm  tracking-wider text-on-surface">
                    Could not embed the PDF in this browser.
                  </p>
                  <a
                    href={resumePath}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="bg-primary-container text-on-primary-container border-2 border-outline px-4 py-2 font-label-bold text-xs  shadow-[3px_3px_0px_0px_var(--shadow-color)] cursor-none"
                  >
                    Open {active?.url || "resume.pdf"}
                  </a>
                </div>
              )}

              {loadState === "ready" && embedSrc && (
                <iframe
                  key={active?.id}
                  src={embedSrc}
                  title={`Aryan Dani ${active?.label || ""} resume PDF`}
                  tabIndex={-1}
                  className={`block w-full border-0 bg-white pointer-events-none ${iframeMinHeight}`}
                />
              )}
            </div>
          </m.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
