"use client";

import { useState } from "react";
import { DEFAULT_PLACEHOLDER_IMAGE } from "@/lib/constants";

interface CollectionBannerImageProps {
  src: string;
  alt: string;
  className?: string;
}

export default function CollectionBannerImage({
  src,
  alt,
  className,
}: CollectionBannerImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const activeSrc =
    !src || failedSrc === src ? DEFAULT_PLACEHOLDER_IMAGE : src;

  return (
    <img
      src={activeSrc}
      alt={alt}
      className={className}
      onError={() => {
        if (activeSrc !== DEFAULT_PLACEHOLDER_IMAGE) {
          setFailedSrc(src);
        }
      }}
    />
  );
}
