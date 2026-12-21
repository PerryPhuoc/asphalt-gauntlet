import { redirect } from "next/navigation";
import { verifyAdminSession } from "@/lib/admin-auth";
import { listAdminCars } from "@/lib/admin/car-service";
import { listMapsForAdmin } from "@/lib/admin/map-track-service";
import { listAdminRecords } from "@/lib/admin/record-service";
import AdminDashboard from "./AdminDashboard";

export const instant = false;

type LoadFailureReason = "schema" | "database";
type LoadResult<T> =
  | { status: "available"; data: T }
  | { status: "unavailable"; reason: LoadFailureReason };

function getPrismaCode(error: unknown): string | undefined {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string"
  ) {
    return error.code;
  }
  return undefined;
}

async function loadSection<T>(
  section: string,
  load: () => Promise<T>,
): Promise<LoadResult<T>> {
  try {
    return { status: "available", data: await load() };
  } catch (error) {
    const prismaCode = getPrismaCode(error);
    const reason =
      prismaCode === "P2021" || prismaCode === "P2022"
        ? "schema"
        : "database";

    console.error("Admin section data unavailable", {
      section,
      reason,
      prismaCode: prismaCode ?? "unknown",
    });

    return { status: "unavailable", reason };
  }
}

export default async function AdminPage() {
  const isAuthenticated = await verifyAdminSession();

  if (!isAuthenticated) {
    redirect("/admin/login");
  }

  const [cars, maps, records] = await Promise.all([
    loadSection("Cars", listAdminCars),
    loadSection("Maps & Tracks", listMapsForAdmin),
    loadSection("Records", listAdminRecords),
  ]);

  return (
    <AdminDashboard
      cars={cars}
      maps={maps}
      records={records}
    />
  );
}