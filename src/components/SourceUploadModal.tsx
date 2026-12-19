import React, { useState, useRef } from "react";
import { UploadCloud, CheckCircle2, X, Settings, Puzzle, ShieldCheck } from "lucide-react";

interface SourceUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onFileUploaded: (file: File) => Promise<void>;
  isUploading: boolean;
  uploadProgress: number;
  reason?: string;
  currentVideoTitle?: string;
  isAdmin?: boolean;
  onOpenAdminSettings?: () => void;
}

export const SourceUploadModal: React.FC<SourceUploadModalProps> = ({
  isOpen,
  onClose,
  onFileUploaded,
  isUploading,
  uploadProgress,
  reason,
  currentVideoTitle,
  isAdmin = false,
  onOpenAdminSettings
}) => {
  const [dragActive, setDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      setSelectedFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setSelectedFile(e.target.files[0]);
    }
  };

  const handleConfirmUpload = async () => {
    if (!selectedFile) return;
    await onFileUploaded(selectedFile);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs animate-fade-in"
      onClick={() => !isUploading && onClose()}
    >
      <div
        className="bg-white rounded-3xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden relative max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-6 bg-slate-900 text-white relative shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={isUploading}
            aria-label="Close upload dialog"
            className="absolute top-5 right-5 text-slate-400 hover:text-white p-1 rounded-full hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
          <div className="flex items-center gap-3">
            <img
              src="/brand-logo.png"
              alt="SocialClipper logo"
              className="h-11 w-11 rounded-2xl shrink-0 ring-1 ring-white/20 shadow-sm"
            />
            <div>
              <h3 className="text-lg font-bold font-display text-white">Drop Your Video File</h3>
              <p className="text-xs text-slate-400 mt-0.5">
                No YouTube login required — your 5 clips &amp; settings stay saved
              </p>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="p-6 space-y-4 overflow-y-auto">
          <p className="text-xs text-slate-600 leading-relaxed">
            {reason ||
              "Direct cloud link fetching isn't available for this video right now. Drop an MP4, MOV, or WebM file below to render all 5 vertical 9:16 clips immediately."}
          </p>

          {currentVideoTitle && (
            <div className="text-xs text-slate-500 flex items-center gap-1.5 font-medium px-1">
              <span>Project:</span>
              <span className="text-slate-800 font-semibold truncate">{currentVideoTitle}</span>
            </div>
          )}

          {/* Upload Dropzone */}
          <div
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
            onClick={() => !isUploading && fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-2xl p-7 text-center cursor-pointer transition flex flex-col items-center justify-center gap-2 ${
              dragActive
                ? "border-violet-500 bg-violet-50/50"
                : selectedFile
                ? "border-emerald-400 bg-emerald-50/30"
                : "border-slate-200 hover:border-violet-300 hover:bg-slate-50"
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="video/mp4,video/quicktime,video/webm,video/m4v"
              className="hidden"
              onChange={handleFileChange}
              disabled={isUploading}
            />

            {selectedFile ? (
              <div className="flex flex-col items-center gap-2">
                <CheckCircle2 className="h-10 w-10 text-emerald-500" />
                <div className="text-sm font-bold text-slate-900 break-all">{selectedFile.name}</div>
                <div className="text-xs text-slate-500 font-mono">
                  {(selectedFile.size / (1024 * 1024)).toFixed(1)} MB • Click to change file
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2">
                <UploadCloud className="h-10 w-10 text-violet-500" />
                <div className="text-sm font-bold text-slate-800">
                  Drag &amp; drop source video here
                </div>
                <div className="text-xs text-slate-500">
                  or <span className="text-violet-600 font-semibold underline">browse from your device</span> (MP4, MOV, WebM)
                </div>
              </div>
            )}
          </div>

          {/* Progress bar if uploading */}
          {isUploading && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-600 font-medium">
                <span>Uploading to rendering engine...</span>
                <span className="font-mono">{uploadProgress}%</span>
              </div>
              <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
                <div
                  className="bg-violet-600 h-full rounded-full transition-all duration-300"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          {/* Helpful companion tip + rights notice */}
          <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-2 text-[11px] text-slate-600">
            <div className="flex items-start gap-2">
              <Puzzle className="h-3.5 w-3.5 text-violet-600 shrink-0 mt-0.5" />
              <span>
                Using Chrome? The optional <strong>SocialClipper Companion Extension</strong> lets you send links or local video files straight into the studio in 1 click.
              </span>
            </div>
            <div className="flex items-start gap-2 text-slate-500">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
              <span>Only upload and clip videos you own or have permission to edit.</span>
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex items-center justify-between gap-3 pt-1">
            {isAdmin && onOpenAdminSettings ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAdminSettings();
                }}
                disabled={isUploading}
                className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 hover:text-violet-700 transition cursor-pointer"
              >
                <Settings className="h-3.5 w-3.5" />
                <span>Configure Worker</span>
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                disabled={isUploading}
                className="px-4 py-2.5 text-xs font-semibold text-slate-600 hover:text-slate-900 rounded-xl transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!selectedFile || isUploading}
                onClick={handleConfirmUpload}
                className={`px-6 py-2.5 text-xs font-bold rounded-xl transition shadow-sm flex items-center gap-2 cursor-pointer ${
                  !selectedFile || isUploading
                    ? "bg-slate-200 text-slate-400 cursor-not-allowed"
                    : "bg-violet-600 hover:bg-violet-700 text-white"
                }`}
              >
                {isUploading ? (
                  <>
                    <div className="h-3.5 w-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                    <span>Uploading &amp; Rendering...</span>
                  </>
                ) : (
                  <span>Upload &amp; Render 9:16 Clip</span>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
