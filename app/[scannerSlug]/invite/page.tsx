import type { Metadata } from "next";
import InviteForm from "./InviteForm";

export const metadata: Metadata = {
  title: "Set your password · ICAA Ops",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function InvitePage({
  params,
}: {
  params: Promise<{ scannerSlug: string }>;
}) {
  const { scannerSlug } = await params;
  return <InviteForm slug={scannerSlug} />;
}
