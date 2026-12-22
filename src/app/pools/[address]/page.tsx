import PoolDetailPage from "@/components/routes/pool-page";

export const dynamicParams = false;

export function generateStaticParams() {
  return [{ address: "__cloudflare_spa__" }];
}

export default async function Page({
  params,
}: {
  params: Promise<{ address: string }>;
}) {
  const { address } = await params;
  return <PoolDetailPage address={address} />;
}
