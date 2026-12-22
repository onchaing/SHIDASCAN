import TransactionPage from "@/components/routes/transaction-page";

export const dynamicParams = false;

export function generateStaticParams() {
  return [{ hash: "__cloudflare_spa__" }];
}

export default async function Page({
  params,
}: {
  params: Promise<{ hash: string }>;
}) {
  const { hash } = await params;
  return <TransactionPage hash={hash} />;
}
