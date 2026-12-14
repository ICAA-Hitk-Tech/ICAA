import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/auth";
import AdminDashboard from "./AdminDashboard";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin · ICAA Ops",
  robots: { index: false, follow: false },
};

export default async function AdminPage({
  params,
}: {
  params: Promise<{ scannerSlug: string }>;
}) {
  const { scannerSlug } = await params;
  if (!(await getAdminSession())) {
    redirect(`/${scannerSlug}/login?as=admin`);
  }
  return <AdminDashboard slug={scannerSlug} />;
}
