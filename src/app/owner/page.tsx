import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getOwnerSession } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Build your portfolio",
  robots: { index: false, follow: false }
};

export default async function OwnerDashboardPage() {
  const session = await getOwnerSession();
  if (!session) redirect("/sign-in");
  if (!session.workspaceId) redirect("/sign-in?error=workspace");

  // AI creation is the primary workspace entry. Secondary workspace tools
  // remain available through the workspace navigation.
  redirect("/owner/cms");
}
