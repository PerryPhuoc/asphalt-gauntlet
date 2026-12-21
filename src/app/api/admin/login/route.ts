
import { NextRequest, NextResponse } from "next/server";
import {
  createAdminSession,
  verifyAdminTotp,
} from "@/lib/admin-auth";

export async function POST(request: NextRequest) {
  try {
    const body: unknown = await request.json();

    if (
      typeof body !== "object" ||
      body === null ||
      !("token" in body) ||
      typeof body.token !== "string"
    ) {
      return NextResponse.json(
        { error: "A six-digit authenticator code is required." },
        { status: 400 }
      );
    }

    if (!verifyAdminTotp(body.token)) {
      return NextResponse.json(
        { error: "Invalid or expired authenticator code." },
        { status: 401 }
      );
    }

    await createAdminSession();

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Admin login failed:", error);

    return NextResponse.json(
      { error: "Unable to complete admin login." },
      { status: 500 }
    );
  }
}
    