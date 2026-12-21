import type { ReactNode } from "react";

export function DetailRow({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="grid gap-1 border-b border-line px-5 py-4 last:border-b-0 sm:grid-cols-[190px_1fr] sm:items-center sm:gap-6">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="min-w-0 break-all text-sm text-white">{children}</dd>
    </div>
  );
}

export function MonoLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <a className="font-mono text-accent hover:underline" href={href}>
      {children}
    </a>
  );
}
