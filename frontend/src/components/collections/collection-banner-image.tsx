"use client";

import { useState } from "react";
import { DEFAULT_PLACEHOLDER_IMAGE } from "@/lib/constants";

interface CollectionBannerImageProps {
  src: string;
  alt: string;
  className?: string;
  width?: number;
  height?: number;
  fetchPriority?: "high" | "low" | "auto";
}

export default function CollectionBannerImage({
  src,
  alt,
  className,
  width,
  height,
  fetchPriority,
}: CollectionBannerImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const activeSrc =
    !src || failedSrc === src ? DEFAULT_PLACEHOLDER_IMAGE : src;

  return (
    <img
      src={activeSrc}
      alt={alt}
      width={width}
      height={height}
      fetchPriority={fetchPriority}
      loading="eager"
      decoding="async"
      className={className}
      onError={() => {
        if (activeSrc !== DEFAULT_PLACEHOLDER_IMAGE) {
          setFailedSrc(src);
        }
      }}
    />
  );
}
