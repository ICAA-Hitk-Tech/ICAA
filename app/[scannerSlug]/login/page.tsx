import type { Metadata } from "next";
import LoginForm from "./LoginForm";

export const metadata: Metadata = {
  title: "Sign in · ICAA Ops",
  robots: { index: false, follow: false },
};

export default async function LoginPage({
  params,
  searchParams,
}: {
  params: Promise<{ scannerSlug: string }>;
  searchParams: Promise<{ as?: string }>;
}) {
  const { scannerSlug } = await params;
  const { as } = await searchParams;
  return (
    <LoginForm
      slug={scannerSlug}
      initialMode={as === "admin" ? "admin" : "volunteer"}
    />
  );
}
