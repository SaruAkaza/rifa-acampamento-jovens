import { randomBytes } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { slugifyText } from "@/core/client";

const UPLOADS_DIR = path.join(process.cwd(), "data", "uploads");
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const SAFE_FILENAME_REGEX = /^[a-z0-9-]+-[a-f0-9]+\.(png|jpg|webp|gif)$/;

const MIME_TO_EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};

const NAME_EXT_TO_EXT: Record<string, string> = {
  png: "png",
  jpg: "jpg",
  jpeg: "jpg",
  jfif: "jpg",
  webp: "webp",
  gif: "gif",
};

const EXT_TO_MIME: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
};

export class UploadValidationError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
  ) {
    super(message);
  }
}

function sanitizeBaseName(originalName: string): string {
  const withoutExt = originalName.replace(/\.[^.]+$/, "");
  return slugifyText(withoutExt, 32) || "imagem";
}

export async function saveUploadedCampaignImage(
  file: File,
): Promise<{ url: string }> {
  if (process.env.VERCEL === "1") {
    throw new UploadValidationError(
      "UPLOAD_UNAVAILABLE_ON_SERVERLESS",
      'Upload direto em disco não está disponível na Vercel. Use o campo "Adicionar URL" com um link público de imagem (PNG/JPG).',
      400,
    );
  }

  const nameExt = file.name.split(".").pop()?.toLowerCase() ?? "";
  const ext = MIME_TO_EXT[file.type.toLowerCase()] ?? NAME_EXT_TO_EXT[nameExt];
  if (!ext) {
    throw new UploadValidationError(
      "INVALID_FILE_TYPE",
      "Formato de imagem não suportado. Envie PNG, JPG, WebP ou GIF.",
      400,
    );
  }

  if (file.size <= 0 || file.size > MAX_IMAGE_BYTES) {
    throw new UploadValidationError(
      "INVALID_FILE_SIZE",
      "A imagem deve ter entre 1 byte e 10 MB.",
      400,
    );
  }

  const baseName = sanitizeBaseName(file.name);
  const randomSuffix = randomBytes(6).toString("hex");
  const filename = `${baseName}-${randomSuffix}.${ext}`;

  await fs.mkdir(UPLOADS_DIR, { recursive: true });
  const targetPath = path.join(UPLOADS_DIR, filename);
  const buffer = Buffer.from(await file.arrayBuffer());
  await fs.writeFile(targetPath, buffer);

  return {
    url: `/api/uploads/${filename}`,
  };
}

export async function readUploadedCampaignImage(
  filename: string,
): Promise<{ buffer: Buffer; contentType: string } | null> {
  if (!SAFE_FILENAME_REGEX.test(filename)) {
    return null;
  }

  const ext = filename.split(".").pop() ?? "";
  const contentType = EXT_TO_MIME[ext];
  if (!contentType) {
    return null;
  }

  const resolvedPath = path.resolve(UPLOADS_DIR, filename);
  if (!resolvedPath.startsWith(path.resolve(UPLOADS_DIR) + path.sep)) {
    return null;
  }

  try {
    const buffer = await fs.readFile(resolvedPath);
    return { buffer, contentType };
  } catch {
    return null;
  }
}
