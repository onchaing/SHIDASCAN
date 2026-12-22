"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { getToken } from "@/lib/explorer-api";
import nativeLogo from "../../design/logo-blue.png";

const iconRequests = new Map<string, Promise<string | null>>();

function iconUrlFor(address: string): Promise<string | null> {
  const key = address.toLowerCase();
  const cached = iconRequests.get(key);
  if (cached) return cached;

  const request = getToken(key)
    .then((token) => {
      if (!token.icon_url) return null;
      const url = new URL(token.icon_url, "https://shidoscan.net");
      return url.protocol === "https:" ? url.toString() : null;
    })
    .catch(() => null);
  iconRequests.set(key, request);
  return request;
}

function fallbackColor(value: string): string {
  let hash = 0;
  for (const character of value) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  return `hsl(${hash % 360} 45% 88%)`;
}

export function TokenLogo({
  address,
  symbol,
  size = 32,
  className = "",
  native = false,
}: {
  address: string;
  symbol: string;
  size?: number;
  className?: string;
  native?: boolean;
}) {
  const containerRef = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);
  const [iconUrl, setIconUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const element = containerRef.current;
    if (!element || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "120px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!visible || !/^0x[0-9a-f]{40}$/i.test(address)) return;
    let active = true;
    void iconUrlFor(address).then((value) => {
      if (active) setIconUrl(value);
    });
    return () => {
      active = false;
    };
  }, [address, visible]);

  const initial = symbol.trim().slice(0, 1).toUpperCase() || "?";
  return (
    <span
      ref={containerRef}
      className={`token-logo ${className}`}
      style={{ width: size, height: size, backgroundColor: fallbackColor(address) }}
      aria-label={`${symbol} token`}
    >
      {native ? (
        <Image
          src={nativeLogo}
          alt=""
          width={size}
          height={size}
          unoptimized
        />
      ) : iconUrl && !failed ? (
        <Image
          src={iconUrl}
          alt=""
          width={size}
          height={size}
          unoptimized
          onError={() => setFailed(true)}
        />
      ) : (
        <span aria-hidden="true">{initial}</span>
      )}
    </span>
  );
}
