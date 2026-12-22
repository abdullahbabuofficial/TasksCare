import { useId, useState } from "react";
import { ImageOff, Upload, X } from "lucide-react";
import { Card } from "./ui/card";
import { Button } from "./ui/button";
import { Icon3D } from "./ui/icon-3d";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

const ALLOWED_IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const ACCEPT_IMAGE_ATTR = "image/png,image/jpeg,image/webp";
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
}

export function UploadProof({
  onUpload,
  onRemove,
  preview,
  inputId,
  previewAlt,
  title = "Upload Screenshot",
  description = "PNG, JPG, or WebP up to 10MB",
  dropLabel = "Drag & drop or click to browse",
  objectFit = "contain",
}: UploadProofProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [failedPreview, setFailedPreview] = useState<string | null>(null);
  const generatedId = useId();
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
    if (!ALLOWED_IMAGE_TYPES.has(file.type.toLowerCase())) {
      toast.error("Please upload a PNG, JPG, or WebP image file.");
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
      <Card className="relative overflow-hidden bg-muted/30">
        {previewError ? (
          <div
            role="alert"
            className="flex h-64 w-full flex-col items-center justify-center gap-2 px-6 text-center"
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
              "h-64 w-full",
              objectFit === "cover" ? "object-cover" : "object-contain",
            )}
            onError={() => {
              setFailedPreview(preview);
              toast.error("Could not preview this image. Please try another file.");
            }}
          />
        )}
        <Button
          type="button"
          variant="destructive"
          size="icon"
          aria-label="Remove uploaded image"
          className="absolute right-2 top-2"
          onClick={onRemove}
        >
          <X className="size-4" aria-hidden="true" />
        </Button>
      </Card>
    );
  }

  return (
    <Card
      className={cn(
        "group rounded-2xl border-2 border-dashed bg-muted/20 transition-[border-color,background-color,box-shadow] focus-within:border-primary focus-within:ring-[3px] focus-within:ring-primary/15 hover:border-primary/45 hover:bg-primary/[0.03] dark:bg-white/[0.02]",
        isDragging ? "border-primary bg-primary/[0.06]" : "border-border",
      )}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <label
        htmlFor={resolvedInputId}
        className="flex cursor-pointer flex-col items-center justify-center px-5 py-7 text-center sm:p-8"
      >
        <Icon3D
          icon={Upload}
          variant="primary"
          size="xl"
          interactive
          className="size-14 rounded-2xl"
          iconClassName="size-6"
        />
        <p className="mt-4 text-sm font-semibold tracking-tight text-foreground sm:text-base">{title}</p>
        <p className="mt-1 text-xs text-muted-foreground sm:text-sm">{dropLabel}</p>
        <p className="mt-2 rounded-full border border-border/70 bg-card px-3 py-0.5 text-[11px] font-medium text-muted-foreground">
          {description}
        </p>
        <input
          id={resolvedInputId}
          type="file"
          className="sr-only"
          accept={ACCEPT_IMAGE_ATTR}
          onChange={handleFileInput}
        />
      </label>
    </Card>
  );
}
