import { useId, useState } from "react";
import { Upload, X } from "lucide-react";
import { Card } from "./ui/card";
import { Button } from "./ui/button";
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
}

export function UploadProof({
  onUpload,
  onRemove,
  preview,
  inputId,
  previewAlt,
}: UploadProofProps) {
  const [isDragging, setIsDragging] = useState(false);
  const generatedId = useId();
  const resolvedInputId = inputId ?? generatedId;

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
      <Card className="relative overflow-hidden">
        <img
          src={preview}
          alt={previewAlt ?? "Uploaded image preview"}
          className="h-64 w-full object-cover"
          onError={() => {
            toast.error("Could not preview this image. Please try another file.");
          }}
        />
        <Button
          type="button"
          variant="destructive"
          size="icon"
          aria-label="Remove uploaded image"
          className="absolute right-2 top-2 size-11 md:size-9"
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
        "border-2 border-dashed transition-colors focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50",
        isDragging ? "border-primary bg-primary/5" : "border-muted-foreground/25",
      )}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <label
        htmlFor={resolvedInputId}
        className="flex cursor-pointer flex-col items-center justify-center p-8 text-center"
      >
        <div className="rounded-full bg-primary/10 p-4">
          <Upload className="size-8 text-primary" aria-hidden="true" />
        </div>
        <p className="mt-4 font-medium">Upload Screenshot</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Drag &amp; drop or click to browse
        </p>
        <p className="mt-2 text-xs text-muted-foreground">PNG, JPG, or WebP up to 10MB</p>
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
