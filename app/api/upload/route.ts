import { put } from "@vercel/blob";
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/rbac";

const MAX_UPLOAD_BYTES = 4.5 * 1024 * 1024; // 4.5 MB
const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/avif",
  "image/gif",
]);
const ALLOWED_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp", ".avif", ".gif"]);

function sanitizeFilename(raw: string): string | null {
  const base = raw.split(/[/\\]/).pop() || "";
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, "-").replace(/^\.+/, "");
  if (!cleaned || cleaned.length > 180) return null;
  const dotIdx = cleaned.lastIndexOf(".");
  if (dotIdx === -1) return null;
  const ext = cleaned.slice(dotIdx).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) return null;
  return cleaned;
}

export async function POST(request: Request): Promise<NextResponse> {
  const session = await getSessionUser();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if ((session.user as Record<string, unknown>).role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const rawFilename = searchParams.get("filename");

  if (!rawFilename) {
    return NextResponse.json({ error: "Filename is required" }, { status: 400 });
  }

  const safeFilename = sanitizeFilename(rawFilename);
  if (!safeFilename) {
    return NextResponse.json(
      { error: "Invalid file name or unsupported file type. Allowed: JPG, PNG, WebP, AVIF, GIF." },
      { status: 400 }
    );
  }

  const contentType = (request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (contentType && !ALLOWED_MIME_TYPES.has(contentType)) {
    return NextResponse.json(
      { error: "Unsupported content type. Only raster images are allowed." },
      { status: 415 }
    );
  }

  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader) {
    const length = Number(contentLengthHeader);
    if (Number.isFinite(length) && length > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: "File is too large. Maximum upload size is 4.5 MB." },
        { status: 413 }
      );
    }
  }

  if (!request.body) {
    return NextResponse.json({ error: "Empty request body" }, { status: 400 });
  }

  try {
    const buffer = await request.arrayBuffer();
    if (buffer.byteLength === 0) {
      return NextResponse.json({ error: "Empty file" }, { status: 400 });
    }
    if (buffer.byteLength > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: "File is too large. Maximum upload size is 4.5 MB." },
        { status: 413 }
      );
    }

    const blob = await put(safeFilename, buffer, {
      access: "public",
      contentType: contentType || undefined,
    });

    return NextResponse.json(blob);
  } catch (error) {
    console.error("Error uploading to Vercel Blob:", error);
    return NextResponse.json({ error: "Error uploading file" }, { status: 500 });
  }
}
