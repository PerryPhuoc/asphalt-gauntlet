
import { NextResponse } from "next/server";
import { destroyAdminSession } from "@/lib/admin-auth";

export async function POST() {
  try {
    await destroyAdminSession();

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Admin logout failed:", error);

    return NextResponse.json(
      { error: "Unable to complete admin logout." },
      { status: 500 }
    );
  }
}
