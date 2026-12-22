"use client";

import { Heart, Shirt } from "lucide-react";
import Link from "next/link";
import { useImageUrl } from "@/hooks/useImageUrl";
import type { WardrobeItem } from "@/lib/db";
import { ColorDot } from "./ColorPicker";
import { tr } from "@/lib/i18n";

/** Vignette d'un vêtement dans la galerie. */
export function ItemCard({ item }: { item: WardrobeItem }) {
  const url = useImageUrl(item.imageThumbId);
  const cutout = Boolean(item.imageCutoutId);

  return (
    <Link href={`/dressing/article/?id=${item.id}`} className="group block" data-testid="item-card">
      <div className="relative aspect-[4/5] overflow-hidden rounded-[1.1rem] border border-line bg-sand/45 transition-transform group-active:scale-[0.98]">
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element -- image locale (Blob)
          <img src={url} alt="" loading="lazy" className={cutout ? "size-full object-contain p-4 drop-shadow-md" : "size-full object-cover"} />
        ) : (
          <div className="grid size-full place-items-center text-taupe">
            <Shirt className="size-10" strokeWidth={1.2} />
          </div>
        )}
        {item.favorite && (
          <span className="absolute top-2 right-2 grid size-7 place-items-center rounded-full bg-ivory/90 text-blush-deep">
            <Heart className="size-3.5 fill-current" />
          </span>
        )}
      </div>
      <div className="mt-2 px-0.5">
        <p className="truncate text-[13.5px] font-medium">{item.name}</p>
        <p className="flex items-center gap-1.5 truncate text-[11.5px] text-muted">
          <ColorDot id={item.primaryColor} className="size-2.5" />
          {tr(item.subcategory) ?? item.brand ?? " "}
        </p>
      </div>
    </Link>
  );
}
