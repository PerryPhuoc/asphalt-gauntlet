import { NextRequest, NextResponse } from "next/server";
import { verifyAdminSession } from "@/lib/admin-auth";

const BUCKET_NAME = "game-assets";
const MAX_FILE_SIZE = 5 * 1024 * 1024;

const ALLOWED_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};

const UPLOAD_FOLDERS = [
  "cars",
  "evo-parts",
  "maps",
  "map-logos",
  "tracks",
] as const;

export async function POST(request: NextRequest) {
  try {
    if (!(await verifyAdminSession())) {
      return NextResponse.json(
        { error: "Unauthorized." },
        { status: 401 }
      );
    }

    const supabaseUrl = process.env.SUPABASE_URL;
    const secretKey = process.env.SUPABASE_SECRET_KEY;

    if (!supabaseUrl || !secretKey) {
      return NextResponse.json(
        { error: "Storage configuration is missing." },
        { status: 500 }
      );
    }

    const formData = await request.formData();
    const file = formData.get("file");
    const folder = formData.get("folder");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "An image file is required." },
        { status: 400 }
      );
    }

    if (
      typeof folder !== "string" ||
      !UPLOAD_FOLDERS.includes(
        folder as (typeof UPLOAD_FOLDERS)[number]
      )
    ) {
      return NextResponse.json(
        { error: "Invalid upload category." },
        { status: 400 }
      );
    }

    const extension = ALLOWED_TYPES[file.type];

    if (!extension) {
      return NextResponse.json(
        { error: "Unsupported image format." },
        { status: 400 }
      );
    }

    if (file.size === 0 || file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: "Image must be between 1 byte and 5 MB." },
        { status: 400 }
      );
    }

    const objectPath = `${folder}/${crypto.randomUUID()}.${extension}`;

    const uploadUrl =
      `${supabaseUrl.replace(/\/+$/, "")}` +
      `/storage/v1/object/${BUCKET_NAME}/${objectPath}`;

    const uploadResponse = await fetch(uploadUrl, {
      method: "POST",
      headers: {
        apikey: secretKey,
        "Content-Type": file.type,
        "Cache-Control": "3600",
      },
      body: await file.arrayBuffer(),
      cache: "no-store",
    });

    if (!uploadResponse.ok) {
      console.error(
        "Supabase Storage upload failed:",
        uploadResponse.status,
        await uploadResponse.text()
      );

      return NextResponse.json(
        { error: "Image upload failed." },
        { status: 502 }
      );
    }

    const publicUrl =
      `${supabaseUrl.replace(/\/+$/, "")}` +
      `/storage/v1/object/public/${BUCKET_NAME}/${objectPath}`;

    return NextResponse.json({
      success: true,
      url: publicUrl,
      path: objectPath,
    });
  } catch (error) {
    console.error("Admin image upload failed:", error);

    return NextResponse.json(
      { error: "Unable to upload image." },
      { status: 500 }
    );
  }
}