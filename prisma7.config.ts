import dotenv from "dotenv";
import { defineConfig, env } from "@prisma/prisma7/config";

dotenv.config({ path: ".env.local" });

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations-supabase",
  },
  datasource: {
    url: env("DIRECT_URL"),
  },
});