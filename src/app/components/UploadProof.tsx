import { useId, useRef, useState } from "react";
import { ImageOff, RefreshCw, Upload, X } from "lucide-react";
import { Card } from "./ui/card";
import { Button } from "./ui/button";
import { Icon3D } from "./ui/icon-3d";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

const ALLOWED_IMAGE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/heic",
  "image/heif",
  "image/gif",
  "image/avif",
]);
const ALLOWED_IMAGE_EXTENSIONS = /\.(png|jpe?g|webp|heic|heif|gif|avif)$/i;
const ACCEPT_IMAGE_ATTR =
  "image/png,image/jpeg,image/webp,image/heic,image/heif,image/*";
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10MB in bytes

interface UploadProofProps {
  onUpload?: (file: File) => void;
  onRemove?: () => void;
  preview?: string;
  inputId?: string;
  previewAlt?: string;
  title?: string;
  description?: string;
  dropLabel?: string;
  objectFit?: "cover" | "contain";
  capture?: "environment" | "user";
  invalid?: boolean;
  ariaDescribedBy?: string;
}

export function UploadProof({
  onUpload,
  onRemove,
  preview,
  inputId,
  previewAlt,
  title = "Upload Screenshot",
  description = "PNG, JPG, or WebP up to 10MB",
  dropLabel,
  objectFit = "contain",
  capture,
  invalid = false,
  ariaDescribedBy,
}: UploadProofProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [failedPreview, setFailedPreview] = useState<string | null>(null);
  const generatedId = useId();
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const resolvedInputId = inputId ?? generatedId;
  const previewError = preview != null && failedPreview === preview;

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      setIsDragging(false);
    }
  };

  const validateFile = (file: File): boolean => {
    const mime = file.type.trim().toLowerCase();
    const isSvg = mime === "image/svg+xml" || /\.svg$/i.test(file.name);
    const hasAllowedMime =
      ALLOWED_IMAGE_TYPES.has(mime) ||
      (mime.startsWith("image/") && ALLOWED_IMAGE_EXTENSIONS.test(file.name));
    const hasFallbackExt =
      mime.length === 0 && ALLOWED_IMAGE_EXTENSIONS.test(file.name);

    if (isSvg || (!hasAllowedMime && !hasFallbackExt)) {
      toast.error("Please upload a PNG, JPG, WebP, or HEIC image file.");
      return false;
    }

    if (file.size === 0) {
      toast.error("The selected file is empty. Please choose another image.");
      return false;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      toast.error("File size must be less than 10MB");
      return false;
    }

    return true;
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    if (file && validateFile(file)) {
      onUpload?.(file);
    }
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && validateFile(file)) {
      onUpload?.(file);
    }
    // Reset so re-selecting the same filename triggers onChange again.
    e.target.value = "";
  };

  if (preview) {
    return (
      <Card className="relative gap-0 overflow-hidden bg-muted/30 focus-within:ring-2 focus-within:ring-ring/50">
        {previewError ? (
          <div
            role="alert"
            className="flex h-44 w-full flex-col items-center justify-center gap-2 px-6 text-center sm:h-56"
          >
            <ImageOff className="size-8 text-muted-foreground" aria-hidden="true" />
            <p className="text-sm font-medium text-foreground">Preview unavailable</p>
            <p className="text-xs text-muted-foreground">
              Could not display this image. Remove it and try another file.
            </p>
          </div>
        ) : (
          <img
            src={preview}
            alt={previewAlt ?? "Uploaded image preview"}
            className={cn(
              "h-44 w-full sm:h-56",
              objectFit === "cover" ? "object-cover" : "object-contain",
            )}
            onError={() => {
              setFailedPreview(preview);
              toast.error("Could not preview this image. Please try another file.");
            }}
          />
        )}
        <div className="absolute right-2 top-2 flex items-center gap-1.5">
          {onUpload && (
            <>
              <input
                ref={replaceInputRef}
                id={resolvedInputId}
                type="file"
                className="sr-only"
                accept={ACCEPT_IMAGE_ATTR}
                capture={capture}
                aria-invalid={invalid || undefined}
                aria-describedby={ariaDescribedBy}
                onChange={handleFileInput}
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                aria-label="Replace uploaded image"
                className="h-11 gap-1.5 bg-background/90 px-3 shadow-sm backdrop-blur-sm [@media(pointer:fine)]:h-9"
                onClick={() => replaceInputRef.current?.click()}
              >
                <RefreshCw className="size-3.5" aria-hidden="true" />
                <span>Replace</span>
              </Button>
            </>
          )}
          <Button
            type="button"
            variant="destructive"
            size="icon"
            aria-label="Remove uploaded image"
            className="size-11 shadow-sm [@media(pointer:fine)]:size-9"
            onClick={onRemove}
          >
            <X className="size-4" aria-hidden="true" />
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <Card
      className={cn(
        "group gap-0 rounded-2xl border-2 border-dashed bg-muted/20 transition-[border-color,background-color,box-shadow] focus-within:ring-[3px] dark:bg-white/[0.02]",
        invalid
          ? "border-destructive bg-destructive/[0.03] focus-within:border-destructive focus-within:ring-destructive/15 hover:border-destructive/80 hover:bg-destructive/[0.05] dark:focus-within:ring-destructive/30"
          : isDragging
            ? "border-primary bg-primary/[0.06] focus-within:border-primary focus-within:ring-primary/15"
            : "border-border focus-within:border-primary focus-within:ring-primary/15 hover:border-primary/45 hover:bg-primary/[0.03]",
      )}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <label
        htmlFor={resolvedInputId}
        className="flex cursor-pointer touch-manipulation flex-col items-center justify-center px-4 py-6 text-center sm:p-8"
      >
        <Icon3D
          icon={Upload}
          variant="primary"
          size="xl"
          interactive
          className="size-12 rounded-2xl sm:size-14"
          iconClassName="size-5 sm:size-6"
        />
        <p className="mt-3.5 text-sm font-semibold tracking-tight text-foreground sm:mt-4 sm:text-base">{title}</p>
        {dropLabel ? (
          <p className="mt-1 text-xs text-muted-foreground sm:text-sm">{dropLabel}</p>
        ) : (
          <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
            <span className="[@media(pointer:fine)]:hidden">Tap to upload a photo</span>
            <span className="hidden [@media(pointer:fine)]:inline">Drag &amp; drop or click to browse</span>
          </p>
        )}
        <p className="mt-2 rounded-full border border-border/70 bg-card px-3 py-0.5 text-[11px] font-medium text-muted-foreground">
          {description}
        </p>
        <input
          id={resolvedInputId}
          type="file"
          className="sr-only"
          accept={ACCEPT_IMAGE_ATTR}
          capture={capture}
          aria-invalid={invalid || undefined}
          aria-describedby={ariaDescribedBy}
          onChange={handleFileInput}
        />
      </label>
    </Card>
  );
}
