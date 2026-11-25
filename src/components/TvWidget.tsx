"use client";

import { useEffect, useRef } from "react";

/** Widget embed resmi TradingView. `config` harus stabil (useMemo) agar tidak dimuat ulang tiap render. */
export function TvWidget({ script, config }: { script: string; config: Record<string, unknown> }) {
  const host = useRef<HTMLDivElement>(null);
  const json = JSON.stringify(config);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    el.replaceChildren();
    const widget = document.createElement("div");
    widget.className = "tradingview-widget-container__widget";
    widget.style.height = "100%";
    widget.style.width = "100%";
    const tag = document.createElement("script");
    tag.src = `https://s3.tradingview.com/external-embedding/${script}.js`;
    tag.async = true;
    tag.text = json;
    el.append(widget, tag);
    return () => el.replaceChildren();
  }, [script, json]);

  return (
    <div className="relative min-h-0 flex-1">
      <p className="absolute inset-0 grid place-items-center px-4 text-center text-fg-dim">
        Memuat dari TradingView. Bila tetap kosong, periksa koneksi internet.
      </p>
      <div ref={host} className="tradingview-widget-container absolute inset-0" />
    </div>
  );
}
