import { cva, type VariantProps } from "class-variance-authority";
import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

const buttonStyles = cva(
  "inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 text-sm font-semibold transition-colors disabled:pointer-events-none disabled:opacity-45",
  {
    variants: {
      variant: {
        primary: "bg-accent text-[#07120d] hover:bg-accent/85",
        secondary: "border border-line bg-panel-2 text-white hover:bg-panel-3",
        ghost: "text-muted hover:bg-panel-2 hover:text-white",
        danger: "bg-red-500/15 text-red-300 hover:bg-red-500/25",
      },
      size: {
        default: "h-10",
        small: "h-8 rounded-lg px-3 text-xs",
        icon: "h-10 w-10 p-0",
      },
    },
    defaultVariants: {
      variant: "secondary",
      size: "default",
    },
  },
);

export function Button({
  className,
  variant,
  size,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof buttonStyles>) {
  return (
    <button
      className={cn(buttonStyles({ variant, size }), className)}
      {...props}
    />
  );
}

export function Panel({
  className,
  ...props
}: HTMLAttributes<HTMLElement>) {
  return (
    <section
      className={cn("rounded-2xl border border-line bg-panel", className)}
      {...props}
    />
  );
}

export function PanelHeading({
  title,
  detail,
  action,
}: {
  title: string;
  detail?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4">
      <div>
        <h2 className="text-sm font-semibold text-white">{title}</h2>
        {detail ? <p className="mt-1 text-xs text-muted">{detail}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function Badge({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "green" | "red" | "yellow";
}) {
  const tones = {
    neutral: "border-line bg-panel-2 text-muted",
    green: "border-accent/20 bg-accent/10 text-accent",
    red: "border-red-500/20 bg-red-500/10 text-red-300",
    yellow: "border-amber-400/20 bg-amber-400/10 text-amber-300",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium",
        tones[tone],
      )}
    >
      {children}
    </span>
  );
}

export function DataState({
  loading,
  error,
  empty,
  emptyMessage = "No data available.",
}: {
  loading: boolean;
  error: string | null;
  empty?: boolean;
  emptyMessage?: string;
}) {
  if (loading) {
    return (
      <div className="flex min-h-32 items-center justify-center gap-3 text-sm text-muted">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-accent/30 border-t-accent" />
        Loading live data…
      </div>
    );
  }
  if (error) {
    return (
      <div className="m-4 rounded-xl border border-red-500/20 bg-red-500/5 p-4 text-sm text-red-200">
        <p className="font-medium">Data source unavailable</p>
        <p className="mt-1 break-words text-xs text-red-200/75">{error}</p>
      </div>
    );
  }
  if (empty) {
    return (
      <div className="flex min-h-32 items-center justify-center px-5 text-sm text-muted">
        {emptyMessage}
      </div>
    );
  }
  return null;
}

export function Metric({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail?: string;
}) {
  return (
    <div className="rounded-2xl border border-line bg-panel p-5">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-3 truncate text-xl font-semibold tracking-tight text-white">
        {value}
      </p>
      {detail ? <p className="mt-1 text-xs text-muted">{detail}</p> : null}
    </div>
  );
}
