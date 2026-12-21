import { redirect } from "next/navigation";
import { verifyAdminSession } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import AdminDashboard from "./AdminDashboard";

export const instant = false;

export default async function AdminPage() {
  const isAuthenticated = await verifyAdminSession();

  if (!isAuthenticated) {
    redirect("/admin/login");
  }

  const [cars, maps] = await Promise.all([
    prisma.car.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        brand: true,
        name: true,
        class: true,
        imageUrl: true,
        maxStarLevel: true,
        isActive: true,
      },
    }),
    prisma.map.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        logoUrl: true,
        imageUrl: true,
        isActive: true,
        tracks: {
          orderBy: { name: "asc" },
          select: {
            id: true,
            mapId: true,
            name: true,
            imageUrl: true,
            isActive: true,
          },
        },
      },
    }),
  ]);

  return <AdminDashboard cars={cars} maps={maps} />;
}