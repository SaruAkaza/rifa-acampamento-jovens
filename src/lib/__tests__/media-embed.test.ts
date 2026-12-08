import { describe, expect, it } from "vitest";
import { isVideoEmbedUrl, parseMediaEmbed } from "../media-embed";

describe("media-embed", () => {
  it("reconhece links públicos de Reels e Posts do Instagram", () => {
    expect(
      parseMediaEmbed("https://www.instagram.com/reel/C8AbCdEf123/?igsh=xyz"),
    ).toEqual({
      kind: "instagram",
      embedUrl: "https://www.instagram.com/reel/C8AbCdEf123/embed/",
      originalUrl: "https://www.instagram.com/reel/C8AbCdEf123/?igsh=xyz",
      label: "Vídeo do Instagram",
    });

    expect(parseMediaEmbed("https://instagram.com/reels/XYZ_99/")).toEqual({
      kind: "instagram",
      embedUrl: "https://www.instagram.com/reel/XYZ_99/embed/",
      originalUrl: "https://instagram.com/reels/XYZ_99/",
      label: "Vídeo do Instagram",
    });

    expect(parseMediaEmbed("https://www.instagram.com/p/PostId123/")).toEqual({
      kind: "instagram",
      embedUrl: "https://www.instagram.com/p/PostId123/embed/",
      originalUrl: "https://www.instagram.com/p/PostId123/",
      label: "Vídeo do Instagram",
    });
  });

  it("reconhece links do YouTube (watch, youtu.be e shorts) com autoplay mudo", () => {
    const expectedEmbed =
      "https://www.youtube.com/embed/dQw4w9WgXcQ?autoplay=1&mute=1&playsinline=1&rel=0";

    expect(
      parseMediaEmbed("https://www.youtube.com/watch?v=dQw4w9WgXcQ"),
    ).toEqual({
      kind: "youtube",
      embedUrl: expectedEmbed,
      originalUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      label: "Vídeo do YouTube",
    });

    expect(parseMediaEmbed("https://youtu.be/dQw4w9WgXcQ")).toEqual({
      kind: "youtube",
      embedUrl: expectedEmbed,
      originalUrl: "https://youtu.be/dQw4w9WgXcQ",
      label: "Vídeo do YouTube",
    });

    expect(parseMediaEmbed("https://www.youtube.com/shorts/dQw4w9WgXcQ")).toEqual({
      kind: "youtube",
      embedUrl: expectedEmbed,
      originalUrl: "https://www.youtube.com/shorts/dQw4w9WgXcQ",
      label: "Vídeo do YouTube",
    });
  });

  it("ignora imagens comuns e URLs inválidas", () => {
    expect(isVideoEmbedUrl("/images/campanhas/acampamento-capa.svg")).toBe(false);
    expect(isVideoEmbedUrl("https://cdn.exemplo.org/foto.jpg")).toBe(false);
    expect(isVideoEmbedUrl("javascript:alert(1)")).toBe(false);
  });
});
