"use client";

import { useState } from "react";
import type { PublicCampaignImage } from "@/core/client";

interface CampaignGalleryProps {
  title: string;
  images: PublicCampaignImage[];
}

export function CampaignGallery({ title, images }: CampaignGalleryProps) {
  const [activeIndex, setActiveIndex] = useState(0);

  if (images.length === 0) {
    return (
      <div className="flex aspect-[16/10] w-full items-center justify-center rounded-2xl border border-[#E2E8E2] bg-[#F2F6F1] p-6 text-center text-sm text-[#4B5D56]">
        {title}
      </div>
    );
  }

  const activeImage = images[activeIndex] ?? images[0];

  return (
    <div className="space-y-3">
      <div className="aspect-[16/10] w-full overflow-hidden rounded-2xl border border-[#E2E8E2] bg-[#F2F6F1]">
        <img
          src={activeImage.url}
          alt={activeImage.alt}
          className="h-full w-full object-cover"
        />
      </div>

      {images.length > 1 ? (
        <div className="grid grid-cols-3 gap-3">
          {images.map((image, index) => {
            const isActive = index === activeIndex;
            return (
              <button
                key={image.id}
                type="button"
                onClick={() => setActiveIndex(index)}
                aria-label={`Ver foto ${index + 1}: ${image.alt}`}
                aria-pressed={isActive}
                className={`overflow-hidden rounded-xl border transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#166534] ${
                  isActive
                    ? "border-[#166534] ring-2 ring-[#166534]/30"
                    : "border-[#E2E8E2] opacity-80 hover:opacity-100"
                }`}
              >
                <img
                  src={image.url}
                  alt={image.alt}
                  className="aspect-[16/10] w-full object-cover"
                />
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
