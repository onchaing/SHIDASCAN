import BlockPage from "@/components/routes/block-page";

export const dynamicParams = false;

export function generateStaticParams() {
  return [{ number: "__cloudflare_spa__" }];
}

export default async function Page({
  params,
}: {
  params: Promise<{ number: string }>;
}) {
  const { number } = await params;
  return <BlockPage number={number} />;
}
