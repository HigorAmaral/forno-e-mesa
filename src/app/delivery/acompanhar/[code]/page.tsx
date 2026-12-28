import { redirect } from "next/navigation";
export default async function LegacyTrackRedirect({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ t?: string }>;
}) {
  const { code } = await params;
  const { t } = await searchParams;
  redirect(`/acompanhar/${code}${t ? `?t=${encodeURIComponent(t)}` : ""}`);
}
