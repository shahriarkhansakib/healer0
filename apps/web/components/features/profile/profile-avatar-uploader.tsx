"use client";

import { useRef, useState, useEffect, useCallback } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Camera, Loader2, Trash2, Upload, ZoomIn, ZoomOut, RotateCcw, Move } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const CROP_VIEWPORT_SIZE = 260;
const EXPORT_SIZE = 512;

export interface ProfileAvatarUploaderProps {
  name: string;
  imageUrl?: string | null;
  size?: "md" | "lg";
  variant?: "inline" | "card";
  subtitle?: string;
  onUploaded?: (imageUrl: string | null) => void;
  className?: string;
}

interface UploadAvatarResponse {
  imageUrl: string;
  provider: "cloudinary" | "inline-fallback";
}

interface PendingCropImage {
  objectUrl: string;
  fileName: string;
  naturalWidth: number;
  naturalHeight: number;
}

export function ProfileAvatarUploader({
  name,
  imageUrl,
  size = "lg",
  variant = "inline",
  subtitle = "JPG, PNG, or WebP up to 5 MB",
  onUploaded,
  className,
}: ProfileAvatarUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const queryClient = useQueryClient();

  // Interactive crop modal state
  const [pendingCrop, setPendingCrop] = useState<PendingCropImage | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragStartRef = useRef<{ pointerX: number; pointerY: number; originX: number; originY: number } | null>(null);

  const clampOffset = useCallback(
    (
      nextX: number,
      nextY: number,
      currentZoom: number,
      natW: number,
      natH: number
    ): { x: number; y: number } => {
      const baseScale = Math.max(CROP_VIEWPORT_SIZE / natW, CROP_VIEWPORT_SIZE / natH);
      const renderedW = natW * baseScale * currentZoom;
      const renderedH = natH * baseScale * currentZoom;
      const maxX = Math.max(0, (renderedW - CROP_VIEWPORT_SIZE) / 2);
      const maxY = Math.max(0, (renderedH - CROP_VIEWPORT_SIZE) / 2);
      return {
        x: Math.min(maxX, Math.max(-maxX, nextX)),
        y: Math.min(maxY, Math.max(-maxY, nextY)),
      };
    },
    []
  );

  // Clean up object URL on unmount or modal close
  useEffect(() => {
    return () => {
      if (pendingCrop?.objectUrl) {
        URL.revokeObjectURL(pendingCrop.objectUrl);
      }
    };
  }, [pendingCrop?.objectUrl]);

  const closeCropModal = () => {
    if (pendingCrop?.objectUrl) {
      URL.revokeObjectURL(pendingCrop.objectUrl);
    }
    setPendingCrop(null);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  };

  const invalidateAvatarQueries = () => {
    queryClient.invalidateQueries({ queryKey: ["account", "profile"] });
    queryClient.invalidateQueries({ queryKey: ["doctor-profile"] });
    queryClient.invalidateQueries({ queryKey: ["auth", "me"] });
    queryClient.invalidateQueries({ queryKey: ["appointments", "doctors"] });
    queryClient.invalidateQueries({ queryKey: ["psychologist-directory"] });
  };

  const uploadMutation = useMutation({
    mutationFn: async (file: File): Promise<UploadAvatarResponse> => {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/account/avatar", {
        method: "POST",
        credentials: "include",
        body: formData,
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ message: "Failed to upload profile picture." }));
        throw new Error(err.message || `Upload failed (${res.status})`);
      }

      return res.json();
    },
    onSuccess: (data) => {
      toast.success(
        data.provider === "cloudinary"
          ? "Profile picture uploaded to Cloudinary."
          : "Profile picture updated."
      );
      invalidateAvatarQueries();
      onUploaded?.(data.imageUrl);
      closeCropModal();
    },
    onError: (err: Error) => {
      toast.error(err.message || "Failed to upload profile picture.");
    },
  });

  const removeMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/account/avatar", {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ message: "Failed to remove profile picture." }));
        throw new Error(err.message || "Failed to remove profile picture.");
      }
      return res.json();
    },
    onSuccess: () => {
      toast.success("Profile picture removed.");
      invalidateAvatarQueries();
      onUploaded?.(null);
    },
    onError: (err: Error) => {
      toast.error(err.message || "Failed to remove profile picture.");
    },
  });

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!ALLOWED_MIME_TYPES.includes(file.type)) {
      toast.error("Please select a JPEG, PNG, WebP, or GIF image.");
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      toast.error("Image must be 5 MB or smaller.");
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const probe = new Image();
    probe.onload = () => {
      const natW = probe.naturalWidth || 512;
      const natH = probe.naturalHeight || 512;
      const baseScale = Math.max(CROP_VIEWPORT_SIZE / natW, CROP_VIEWPORT_SIZE / natH);
      const renderedH = natH * baseScale;
      // Bias initial framing slightly toward the upper portrait so faces are centered immediately
      const maxY = Math.max(0, (renderedH - CROP_VIEWPORT_SIZE) / 2);
      const initialY = natH > natW ? Math.round(maxY * 0.55) : 0;

      setZoom(1);
      setOffset({ x: 0, y: initialY });
      setPendingCrop({
        objectUrl,
        fileName: file.name,
        naturalWidth: natW,
        naturalHeight: natH,
      });
    };
    probe.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      toast.error("Could not read image file.");
    };
    probe.src = objectUrl;
  };

  const handleZoomChange = (nextZoom: number) => {
    setZoom(nextZoom);
    if (pendingCrop) {
      setOffset((prev) =>
        clampOffset(prev.x, prev.y, nextZoom, pendingCrop.naturalWidth, pendingCrop.naturalHeight)
      );
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pendingCrop) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = {
      pointerX: e.clientX,
      pointerY: e.clientY,
      originX: offset.x,
      originY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current || !pendingCrop) return;
    const dx = e.clientX - dragStartRef.current.pointerX;
    const dy = e.clientY - dragStartRef.current.pointerY;
    setOffset(
      clampOffset(
        dragStartRef.current.originX + dx,
        dragStartRef.current.originY + dy,
        zoom,
        pendingCrop.naturalWidth,
        pendingCrop.naturalHeight
      )
    );
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartRef.current) {
      e.currentTarget.releasePointerCapture(e.pointerId);
      dragStartRef.current = null;
    }
  };

  const handleConfirmCropUpload = async () => {
    if (!pendingCrop || !imgRef.current) return;

    try {
      const canvas = document.createElement("canvas");
      canvas.width = EXPORT_SIZE;
      canvas.height = EXPORT_SIZE;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        throw new Error("Canvas context unavailable.");
      }

      const { naturalWidth, naturalHeight } = pendingCrop;
      const baseScale = Math.max(
        CROP_VIEWPORT_SIZE / naturalWidth,
        CROP_VIEWPORT_SIZE / naturalHeight
      );
      const totalScale = baseScale * zoom;
      const ratio = EXPORT_SIZE / CROP_VIEWPORT_SIZE;

      const drawW = naturalWidth * totalScale * ratio;
      const drawH = naturalHeight * totalScale * ratio;
      const drawX = (EXPORT_SIZE - drawW) / 2 + offset.x * ratio;
      const drawY = (EXPORT_SIZE - drawH) / 2 + offset.y * ratio;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(imgRef.current, drawX, drawY, drawW, drawH);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/webp", 0.92)
      );
      if (!blob) {
        throw new Error("Failed to encode cropped image.");
      }

      const cleanBaseName = pendingCrop.fileName.replace(/\.[^.]+$/, "") || "avatar";
      const croppedFile = new File([blob], `${cleanBaseName}.webp`, { type: "image/webp" });
      uploadMutation.mutate(croppedFile);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to prepare cropped photo.";
      toast.error(msg);
    }
  };

  const isBusy = uploadMutation.isPending || removeMutation.isPending;
  const initial = (name.replace(/^Dr\.\s*/i, "").trim()[0] || "U").toUpperCase();
  const avatarDims = size === "lg" ? "w-16 h-16 text-xl" : "w-14 h-14 text-lg";

  const previewBaseScale = pendingCrop
    ? Math.max(
        CROP_VIEWPORT_SIZE / pendingCrop.naturalWidth,
        CROP_VIEWPORT_SIZE / pendingCrop.naturalHeight
      )
    : 1;

  const avatarEl = (
    <div className="relative shrink-0 group">
      <div
        className={cn(
          "rounded-2xl overflow-hidden border border-teal-500/30 bg-teal-600 text-white flex items-center justify-center font-bold shadow-sm select-none",
          avatarDims
        )}
      >
        {imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={imageUrl}
            alt={`${name} profile picture`}
            className="w-full h-full object-cover object-[50%_20%]"
          />
        ) : (
          <span>{initial}</span>
        )}
      </div>

      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={isBusy}
        title="Upload profile picture"
        aria-label="Upload profile picture"
        className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-full bg-card border border-border text-foreground hover:bg-teal-600 hover:text-white hover:border-teal-600 shadow-xs flex items-center justify-center transition-colors cursor-pointer disabled:opacity-60"
      >
        {isBusy ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : (
          <Camera className="w-3.5 h-3.5" />
        )}
      </button>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        onChange={handleFileChange}
        className="hidden"
      />
    </div>
  );

  const cropModal = (
    <Dialog open={Boolean(pendingCrop)} onOpenChange={(open) => !open && !isBusy && closeCropModal()}>
      <DialogContent className="sm:max-w-md p-5 sm:p-6 space-y-5">
        <DialogHeader>
          <DialogTitle className="text-base font-bold">Frame Your Face</DialogTitle>
          <DialogDescription className="text-xs">
            Drag to reposition and zoom so your face sits cleanly inside the frame.
          </DialogDescription>
        </DialogHeader>

        {pendingCrop && (
          <div className="space-y-4">
            {/* Interactive Drag & Zoom Viewport */}
            <div className="flex flex-col items-center gap-2">
              <div
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                style={{ width: CROP_VIEWPORT_SIZE, height: CROP_VIEWPORT_SIZE }}
                className="relative rounded-2xl overflow-hidden bg-muted border-2 border-primary/40 shadow-inner cursor-grab active:cursor-grabbing touch-none select-none"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  ref={imgRef}
                  src={pendingCrop.objectUrl}
                  alt="Crop preview"
                  draggable={false}
                  style={{
                    width: pendingCrop.naturalWidth * previewBaseScale * zoom,
                    height: pendingCrop.naturalHeight * previewBaseScale * zoom,
                    transform: `translate(-50%, -50%) translate(${offset.x}px, ${offset.y}px)`,
                  }}
                  className="absolute top-1/2 left-1/2 max-w-none pointer-events-none select-none"
                />

                {/* Subtle Circular Face Guide Overlay */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-3 rounded-full border-2 border-dashed border-white/65 shadow-[0_0_0_9999px_rgba(0,0,0,0.28)]"
                />
              </div>

              <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                <Move className="w-3 h-3" /> Drag photo to center your face
              </span>
            </div>

            {/* Zoom Slider */}
            <div className="flex items-center gap-3 px-1">
              <ZoomOut className="w-4 h-4 text-muted-foreground shrink-0" />
              <input
                type="range"
                min={1}
                max={3}
                step={0.05}
                value={zoom}
                onChange={(e) => handleZoomChange(Number(e.target.value))}
                aria-label="Zoom photo"
                className="flex-1 accent-teal-600 cursor-pointer"
              />
              <ZoomIn className="w-4 h-4 text-muted-foreground shrink-0" />
              <button
                type="button"
                onClick={() => {
                  setZoom(1);
                  setOffset({ x: 0, y: 0 });
                }}
                title="Reset framing"
                className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-border/60">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={closeCropModal}
                disabled={isBusy}
                className="cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handleConfirmCropUpload}
                disabled={isBusy}
                className="bg-teal-600 hover:bg-teal-700 text-white gap-1.5 cursor-pointer"
              >
                {uploadMutation.isPending ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> Uploading...
                  </>
                ) : (
                  <>
                    <Upload className="w-3.5 h-3.5" /> Save &amp; Upload
                  </>
                )}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );

  if (variant === "inline") {
    return (
      <>
        <div className={cn("inline-flex items-center gap-3", className)}>{avatarEl}</div>
        {cropModal}
      </>
    );
  }

  return (
    <>
      <div
        className={cn(
          "flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-2xl border border-border bg-muted/30",
          className
        )}
      >
        <div className="flex items-center gap-4 min-w-0">
          {avatarEl}
          <div className="min-w-0 space-y-0.5">
            <p className="text-sm font-semibold text-foreground">Profile Picture</p>
            <p className="text-xs text-muted-foreground">{subtitle}</p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={isBusy}
            className="px-3.5 py-2 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer disabled:opacity-60"
          >
            {uploadMutation.isPending ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Upload className="w-3.5 h-3.5" />
            )}
            {imageUrl ? "Change Photo" : "Upload Photo"}
          </button>

          {imageUrl && (
            <button
              type="button"
              onClick={() => removeMutation.mutate()}
              disabled={isBusy}
              className="px-3 py-2 rounded-xl border border-border bg-card hover:bg-destructive/10 hover:text-destructive hover:border-destructive/30 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Remove
            </button>
          )}
        </div>
      </div>
      {cropModal}
    </>
  );
}
