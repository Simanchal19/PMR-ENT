"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import { X, ZoomIn, ZoomOut, RotateCw, Check, Move } from "lucide-react";

interface ImageCropperModalProps {
  isOpen: boolean;
  imageSrc: string;
  title: string;
  aspectRatio: number; // width / height, e.g. 4 / 3.65 for portrait, 16 / 9 for hero, 1 for logo
  outputWidth: number;
  outputHeight: number;
  outputMime?: "image/jpeg" | "image/png" | "image/webp";
  onCancel: () => void;
  onCropComplete: (croppedDataUrl: string) => void;
}

export default function ImageCropperModal({
  isOpen,
  imageSrc,
  title,
  aspectRatio,
  outputWidth,
  outputHeight,
  outputMime = "image/jpeg",
  onCancel,
  onCropComplete,
}: ImageCropperModalProps) {
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const dragStartRef = useRef<{ x: number; y: number; origX: number; origY: number } | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setZoom(1);
      setRotation(0);
      setOffset({ x: 0, y: 0 });
      setNaturalSize(null);
    }
  }, [isOpen, imageSrc]);

  const getFrameDims = useCallback(() => {
    const maxW = aspectRatio >= 1.4 ? 480 : 320;
    const width = maxW;
    const height = Math.round(maxW / aspectRatio);
    return { width, height };
  }, [aspectRatio]);

  const { width: frameW, height: frameH } = getFrameDims();

  // Compute base cover scale so image covers the crop frame at zoom = 1
  const getBaseScale = useCallback(() => {
    if (!naturalSize) return 1;
    const isRotated90 = Math.abs(rotation % 180) === 90;
    const effW = isRotated90 ? naturalSize.h : naturalSize.w;
    const effH = isRotated90 ? naturalSize.w : naturalSize.h;
    return Math.max(frameW / effW, frameH / effH);
  }, [naturalSize, rotation, frameW, frameH]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      origX: offset.x,
      origY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setOffset({
      x: dragStartRef.current.origX + dx,
      y: dragStartRef.current.origY + dy,
    });
  };

  const handlePointerUp = () => {
    setIsDragging(false);
    dragStartRef.current = null;
  };

  const handleConfirmCrop = async () => {
    if (!imgRef.current || !naturalSize) return;
    setIsProcessing(true);

    try {
      const canvas = document.createElement("canvas");
      canvas.width = outputWidth;
      canvas.height = outputHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      if (outputMime === "image/jpeg") {
        ctx.fillStyle = "#FAF5E9";
        ctx.fillRect(0, 0, outputWidth, outputHeight);
      } else {
        ctx.clearRect(0, 0, outputWidth, outputHeight);
      }

      const ratioX = outputWidth / frameW;
      const ratioY = outputHeight / frameH;
      const baseScale = getBaseScale();
      const totalScale = baseScale * zoom;

      ctx.save();
      ctx.translate(
        outputWidth / 2 + offset.x * ratioX,
        outputHeight / 2 + offset.y * ratioY
      );
      ctx.rotate((rotation * Math.PI) / 180);
      ctx.scale(totalScale * ratioX, totalScale * ratioY);
      ctx.drawImage(
        imgRef.current,
        -naturalSize.w / 2,
        -naturalSize.h / 2,
        naturalSize.w,
        naturalSize.h
      );
      ctx.restore();

      const quality = outputMime === "image/png" ? undefined : 0.9;
      const dataUrl = canvas.toDataURL(outputMime, quality);
      onCropComplete(dataUrl);
    } finally {
      setIsProcessing(false);
    }
  };

  if (!isOpen || !imageSrc) return null;

  const baseScale = getBaseScale();
  const displayScale = baseScale * zoom;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="bg-white rounded-2xl max-w-xl w-full shadow-2xl border border-slate-200 overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900">{title}</h3>
            <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1.5">
              <Move className="w-3.5 h-3.5 text-amber-600" />
              <span>Drag the image to reposition, and use zoom to frame cleanly.</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="w-8 h-8 rounded-lg hover:bg-slate-200/70 text-slate-500 flex items-center justify-center transition-colors"
            aria-label="Close cropper"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Crop Viewport */}
        <div className="p-5 bg-slate-900 flex flex-col items-center justify-center">
          <div
            ref={frameRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            style={{
              width: `${frameW}px`,
              height: `${frameH}px`,
              maxWidth: "100%",
              touchAction: "none",
            }}
            className={`relative overflow-hidden rounded-xl border-2 border-[#D4AF37] shadow-[0_0_0_9999px_rgba(2,6,23,0.45)] bg-slate-800 select-none ${
              isDragging ? "cursor-grabbing" : "cursor-grab"
            }`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              ref={imgRef}
              src={imageSrc}
              alt="Crop preview"
              draggable={false}
              onLoad={(e) => {
                const target = e.currentTarget;
                setNaturalSize({
                  w: target.naturalWidth || 1,
                  h: target.naturalHeight || 1,
                });
              }}
              style={{
                position: "absolute",
                left: "50%",
                top: "50%",
                maxWidth: "none",
                maxHeight: "none",
                transform: `translate(-50%, -50%) translate(${offset.x}px, ${offset.y}px) rotate(${rotation}deg) scale(${displayScale})`,
                transformOrigin: "center center",
              }}
            />

            {/* Subtle Rule-of-Thirds Overlay */}
            <div className="pointer-events-none absolute inset-0 border border-white/20">
              <div className="absolute inset-x-0 top-1/3 border-t border-white/15" />
              <div className="absolute inset-x-0 top-2/3 border-t border-white/15" />
              <div className="absolute inset-y-0 left-1/3 border-l border-white/15" />
              <div className="absolute inset-y-0 left-2/3 border-l border-white/15" />
            </div>
          </div>
        </div>

        {/* Controls */}
        <div className="p-5 space-y-4 bg-white">
          <div className="flex items-center gap-3">
            <ZoomOut className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              type="range"
              min={0.7}
              max={3}
              step={0.05}
              value={zoom}
              onChange={(e) => setZoom(parseFloat(e.target.value))}
              aria-label="Zoom level"
              className="flex-1 accent-[#B68324]"
            />
            <ZoomIn className="w-4 h-4 text-slate-400 shrink-0" />
            <span className="text-xs font-mono font-semibold text-slate-600 w-11 text-right">
              {Math.round(zoom * 100)}%
            </span>
          </div>

          <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setRotation((prev) => (prev + 90) % 360)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>Rotate 90°</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setZoom(1);
                  setRotation(0);
                  setOffset({ x: 0, y: 0 });
                }}
                className="px-3 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-600 transition-colors"
              >
                Reset
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onCancel}
                className="px-4 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isProcessing || !naturalSize}
                onClick={handleConfirmCrop}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#14243A] hover:bg-[#1c3252] text-white text-xs font-bold shadow-sm transition-colors disabled:opacity-50"
              >
                <Check className="w-3.5 h-3.5 text-[#F3D37A]" />
                <span>{isProcessing ? "Applying..." : "Apply Crop"}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
