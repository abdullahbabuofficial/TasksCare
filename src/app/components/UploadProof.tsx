import { useState } from "react";
import { Upload, X, Image as ImageIcon } from "lucide-react";
import { Card } from "./ui/card";
import { Button } from "./ui/button";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

interface UploadProofProps {
  onUpload?: (file: File) => void;
  onRemove?: () => void;
  preview?: string;
}

export function UploadProof({ onUpload, onRemove, preview }: UploadProofProps) {
  const [isDragging, setIsDragging] = useState(false);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const validateFile = (file: File): boolean => {
    const maxSize = 10 * 1024 * 1024; // 10MB in bytes

    if (!file.type.startsWith("image/")) {
      toast.error("Please upload an image file (PNG, JPG, etc.)");
      return false;
    }

    if (file.size > maxSize) {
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
  };

  if (preview) {
    return (
      <Card className="relative overflow-hidden">
        <img src={preview} alt="Proof" className="w-full h-64 object-cover" />
        <Button
          variant="destructive"
          size="icon"
          className="absolute top-2 right-2"
          onClick={onRemove}
        >
          <X className="size-4" />
        </Button>
      </Card>
    );
  }

  return (
    <Card
      className={cn(
        "border-2 border-dashed transition-colors",
        isDragging ? "border-primary bg-primary/5" : "border-muted-foreground/25"
      )}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <label className="flex cursor-pointer flex-col items-center justify-center p-8 text-center">
        <div className="rounded-full bg-primary/10 p-4">
          <Upload className="size-8 text-primary" />
        </div>
        <p className="mt-4 font-medium">Upload Screenshot</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Drag & drop or click to browse
        </p>
        <p className="mt-2 text-xs text-muted-foreground">PNG, JPG up to 10MB</p>
        <input
          type="file"
          className="hidden"
          accept="image/*"
          onChange={handleFileInput}
        />
      </label>
    </Card>
  );
}
