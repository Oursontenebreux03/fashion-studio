"use client";

import { Shirt } from "lucide-react";
import { useImageUrl } from "@/hooks/useImageUrl";
import { cn } from "@/lib/utils";

/** Miniature d'une pièce (version détourée si elle existe), sur fond uniforme. */
export function PieceImage({
  thumbId,
  cutout,
  alt = "",
  className,
  padding = "p-3",
}: {
  thumbId?: string;
  cutout: boolean;
  alt?: string;
  className?: string;
  padding?: string;
}) {
  const url = useImageUrl(thumbId);
  return (
    <div className={cn("grid place-items-center overflow-hidden bg-sand/50", className)}>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element -- image locale (Blob)
        <img src={url} alt={alt} className={cutout ? cn("size-full object-contain drop-shadow-md", padding) : "size-full object-cover"} />
      ) : (
        <Shirt className="size-1/3 text-taupe" strokeWidth={1.2} />
      )}
    </div>
  );
}
