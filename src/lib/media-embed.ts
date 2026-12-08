// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Matheus Izaias (@SaruAkaza)

export type MediaEmbed =
  | {
      kind: "instagram";
      embedUrl: string;
      originalUrl: string;
      label: string;
    }
  | {
      kind: "youtube";
      embedUrl: string;
      originalUrl: string;
      label: string;
    };

export function parseMediaEmbed(rawUrl: string): MediaEmbed | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return null;
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
  const segments = parsed.pathname.split("/").filter(Boolean);

  if (host === "instagram.com" || host === "instagr.am") {
    const type = segments[0]?.toLowerCase();
    const shortcode = segments[1];
    if (
      shortcode &&
      /^[A-Za-z0-9_-]+$/.test(shortcode) &&
      (type === "reel" || type === "reels" || type === "p" || type === "tv")
    ) {
      const normalizedType = type === "reels" ? "reel" : type;
      return {
        kind: "instagram",
        embedUrl: `https://www.instagram.com/${normalizedType}/${encodeURIComponent(shortcode)}/embed/`,
        originalUrl: trimmed,
        label: "Vídeo do Instagram",
      };
    }
    return null;
  }

  if (host === "youtu.be") {
    const id = segments[0];
    if (id && /^[A-Za-z0-9_-]{6,20}$/.test(id)) {
      return {
        kind: "youtube",
        embedUrl: `https://www.youtube.com/embed/${encodeURIComponent(id)}?autoplay=1&mute=1&playsinline=1&rel=0`,
        originalUrl: trimmed,
        label: "Vídeo do YouTube",
      };
    }
    return null;
  }

  if (host === "youtube.com" || host === "m.youtube.com") {
    if (segments[0] === "watch") {
      const id = parsed.searchParams.get("v");
      if (id && /^[A-Za-z0-9_-]{6,20}$/.test(id)) {
        return {
          kind: "youtube",
          embedUrl: `https://www.youtube.com/embed/${encodeURIComponent(id)}?autoplay=1&mute=1&playsinline=1&rel=0`,
          originalUrl: trimmed,
          label: "Vídeo do YouTube",
        };
      }
    }

    if (
      (segments[0] === "shorts" || segments[0] === "embed") &&
      segments[1] &&
      /^[A-Za-z0-9_-]{6,20}$/.test(segments[1])
    ) {
      return {
        kind: "youtube",
        embedUrl: `https://www.youtube.com/embed/${encodeURIComponent(segments[1])}?autoplay=1&mute=1&playsinline=1&rel=0`,
        originalUrl: trimmed,
        label: "Vídeo do YouTube",
      };
    }
  }

  return null;
}

export function isVideoEmbedUrl(rawUrl: string): boolean {
  return parseMediaEmbed(rawUrl) !== null;
}
