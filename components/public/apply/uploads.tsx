"use client";

import { useRef } from "react";
import { Camera, FileText, IdCard, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { fileSizeError, fmtFileSize } from "@/lib/apply-form";

export const IMAGE_ACCEPT = "image/jpeg,image/png,image/webp";
export const CV_ACCEPT = ".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export function resizeImage(file: File, maxW: number, maxH: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = document.createElement("img");
      img.onload = () => {
        let w = img.width, h = img.height;
        if (w > maxW || h > maxH) {
          const ratio = Math.min(maxW / w, maxH / h);
          w = Math.round(w * ratio);
          h = Math.round(h * ratio);
        }
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        canvas.getContext("2d")!.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", 0.8));
      };
      img.onerror = reject;
      img.src = reader.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

type UploadProps = {
  id: string;
  label: string;
  hint: string;
  accept: string;
  maxBytes: number;
  /** "The photo", "The CV"… used in the size message. */
  what: string;
  error?: string;
  onError: (message: string) => void;
  onFile: (file: File) => Promise<void>;
};

function useFilePicker({ maxBytes, what, onError, onFile }: Pick<UploadProps, "maxBytes" | "what" | "onError" | "onFile">) {
  const ref = useRef<HTMLInputElement>(null);
  const onChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const tooBig = fileSizeError(file.size, maxBytes, what);
    if (tooBig) { onError(tooBig); return; }
    try { await onFile(file); } catch { onError(`${what} couldn't be read. Try another file.`); }
  };
  return { ref, onChange, open: () => ref.current?.click() };
}

/** An image upload with a preview (photo, ID sides). */
export function ImageUpload(props: UploadProps & { preview: string | null; shape?: "portrait" | "card" }) {
  const { id, label, hint, accept, error, preview, shape = "card" } = props;
  const picker = useFilePicker(props);
  const Icon = shape === "portrait" ? Camera : IdCard;
  return (
    <div>
      <p id={`${id}-label`} className="text-sm font-medium text-primary">{label}</p>
      <div className={cn(
        "mt-1.5 flex items-center gap-4 rounded-md border p-3",
        error ? "border-danger-500" : preview ? "border-muted" : "border-dashed",
      )}>
        <div className={cn(
          "grid shrink-0 place-items-center overflow-hidden rounded-md bg-surface-inset text-muted",
          shape === "portrait" ? "h-20 w-20" : "h-16 w-24",
        )}>
          {preview
            // eslint-disable-next-line @next/next/no-img-element -- a local data URL preview; nothing to optimise
            ? <img src={preview} alt={`${label}, chosen`} className="h-full w-full object-cover" />
            : <Icon className="h-6 w-6" aria-hidden="true" />}
        </div>
        <div className="min-w-0 flex-1">
          <Button type="button" variant={preview ? "outline" : "default"} className="h-10" onClick={picker.open}
            aria-describedby={`${id}-hint${error ? ` ${id}-error` : ""}`} aria-labelledby={`${id}-label ${id}-btn`} id={`${id}-btn`}>
            <Upload className="h-4 w-4" aria-hidden="true" /> {preview ? "Replace" : "Choose photo"}
          </Button>
          <p id={`${id}-hint`} className="mt-1.5 text-[13px] text-muted">{hint}</p>
        </div>
      </div>
      {error && <p id={`${id}-error`} className="mt-1.5 text-xs text-danger-700 dark:text-rose-300">{error}</p>}
      <input ref={picker.ref} id={id} type="file" accept={accept} className="hidden" onChange={picker.onChange} />
    </div>
  );
}

/** A document upload (CV) showing the chosen file's name and size. */
export function FileUpload(props: UploadProps & { fileName: string; fileSize: number | null }) {
  const { id, label, hint, accept, error, fileName, fileSize } = props;
  const picker = useFilePicker(props);
  return (
    <div>
      <p id={`${id}-label`} className="text-sm font-medium text-primary">{label}</p>
      <div className={cn("mt-1.5 flex flex-wrap items-center gap-3 rounded-md border p-3", error ? "border-danger-500" : fileName ? "border-muted" : "border-dashed")}>
        <FileText className="h-6 w-6 shrink-0 text-muted" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          {fileName
            ? <p className="truncate text-sm font-medium text-primary">{fileName}{fileSize !== null && <span className="font-normal text-muted"> · {fmtFileSize(fileSize)}</span>}</p>
            : <p className="text-sm text-secondary">No file chosen yet</p>}
          <p id={`${id}-hint`} className="text-[13px] text-muted">{hint}</p>
        </div>
        <Button type="button" variant={fileName ? "outline" : "default"} className="h-10" onClick={picker.open}
          aria-describedby={`${id}-hint${error ? ` ${id}-error` : ""}`} aria-labelledby={`${id}-label ${id}-btn`} id={`${id}-btn`}>
          <Upload className="h-4 w-4" aria-hidden="true" /> {fileName ? "Replace" : "Choose file"}
        </Button>
      </div>
      {error && <p id={`${id}-error`} className="mt-1.5 text-xs text-danger-700 dark:text-rose-300">{error}</p>}
      <input ref={picker.ref} id={id} type="file" accept={accept} className="hidden" onChange={picker.onChange} />
    </div>
  );
}
