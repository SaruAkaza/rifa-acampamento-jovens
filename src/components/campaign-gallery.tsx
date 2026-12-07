"use client";

import { useState } from "react";
import type { PublicCampaignImage } from "@/core/client";
import { parseMediaEmbed } from "@/lib/media-embed";

interface CampaignGalleryProps {
  title: string;
  images: PublicCampaignImage[];
}

export function CampaignGallery({ title, images }: CampaignGalleryProps) {
  const [activeIndex, setActiveIndex] = useState(0);

  if (images.length === 0) {
    return (
      <div className="flex aspect-[16/10] w-full items-center justify-center rounded-2xl border border-[#DCE3DC] bg-[#EEF2ED] p-6 text-center text-sm text-[#4C6057]">
        {title}
      </div>
    );
  }

  const activeItem = images[activeIndex] ?? images[0];
  const activeEmbed = parseMediaEmbed(activeItem.url);

  return (
    <div className="space-y-3">
      {activeEmbed ? (
        <div className="overflow-hidden rounded-2xl border border-[#DCE3DC] bg-[#EEF2ED]">
          {activeEmbed.kind === "instagram" ? (
            <div className="flex flex-col items-center bg-white">
              <iframe
                src={activeEmbed.embedUrl}
                title={activeItem.alt || `${title} — Vídeo do Instagram`}
                className="h-[460px] w-full border-0"
                allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share"
                allowFullScreen
              />
              <div className="flex w-full items-center justify-between border-t border-[#DCE3DC] bg-[#F4F6F3] px-4 py-2 text-xs text-[#4C6057]">
                <span>{activeItem.alt || "Vídeo do Instagram"}</span>
                <a
                  href={activeEmbed.originalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[#146C43] hover:underline"
                >
                  Abrir no Instagram
                </a>
              </div>
            </div>
          ) : (
            <div className="aspect-video w-full bg-black">
              <iframe
                src={activeEmbed.embedUrl}
                title={activeItem.alt || `${title} — Vídeo do YouTube`}
                className="h-full w-full border-0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
              />
            </div>
          )}
        </div>
      ) : (
        <div className="aspect-[16/10] w-full overflow-hidden rounded-2xl border border-[#DCE3DC] bg-[#EEF2ED]">
          <img
            src={activeItem.url}
            alt={activeItem.alt}
            className="h-full w-full object-cover"
          />
        </div>
      )}

      {images.length > 1 ? (
        <div className="grid grid-cols-3 gap-3">
          {images.map((image, index) => {
            const isActive = index === activeIndex;
            const thumbEmbed = parseMediaEmbed(image.url);
            return (
              <button
                key={image.id}
                type="button"
                onClick={() => setActiveIndex(index)}
                aria-label={
                  thumbEmbed
                    ? `Ver vídeo ${index + 1}: ${image.alt || thumbEmbed.label}`
                    : `Ver foto ${index + 1}: ${image.alt}`
                }
                aria-pressed={isActive}
                className={`overflow-hidden rounded-xl border transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#146C43] ${
                  isActive
                    ? "border-[#146C43] ring-2 ring-[#146C43]/30"
                    : "border-[#DCE3DC] opacity-85 hover:opacity-100"
                }`}
              >
                {thumbEmbed ? (
                  <div className="flex aspect-[16/10] w-full flex-col items-center justify-center gap-1 bg-[#E6F4EC] px-2 text-center text-[#0F5434]">
                    <span className="text-base leading-none" aria-hidden="true">
                      ▶
                    </span>
                    <span className="text-[11px] font-semibold">
                      {thumbEmbed.kind === "instagram" ? "Instagram" : "YouTube"}
                    </span>
                  </div>
                ) : (
                  <img
                    src={image.url}
                    alt={image.alt}
                    className="aspect-[16/10] w-full object-cover"
                  />
                )}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
