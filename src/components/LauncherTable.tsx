"use client";

import type { KeyboardEvent, MouseEvent } from "react";
import { useTerminal } from "@/lib/store";
import { TOOLS, splitUrl, type LinkMode, type Tool, type ToolLink } from "@/lib/tools";

/** Warna baris mengikuti konteks yang dipakai tautannya. */
const MODE: Record<LinkMode, { label: string; text: string }> = {
  ticker: { label: "ticker", text: "text-tick" },
  wallet: { label: "wallet", text: "text-wallet" },
  home: { label: "beranda", text: "text-fg-dim" },
};

function Row({
  tool,
  link,
  onOpen,
}: {
  tool: Tool;
  link: ToolLink;
  onOpen: (e: MouseEvent<HTMLAnchorElement>) => void;
}) {
  const { host, path } = splitUrl(link.url);
  const mode = MODE[link.mode];

  return (
    <a
      data-row
      href={link.url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={onOpen}
      title={link.note ? `${host}${path} (${link.note})` : `${host}${path}`}
      className="grid h-6 grid-cols-[1.25rem_7.25rem_minmax(0,1fr)] items-center gap-2 bg-panel px-2 hover:bg-raised focus-visible:bg-raised"
    >
      <kbd aria-hidden className="kbd">
        {tool.key}
      </kbd>
      <span className="truncate font-medium">{tool.name}</span>
      <span className={`truncate font-mono text-[11px] ${mode.text}`}>
        {link.mode === "home" ? (link.note ?? host) : path}
      </span>
    </a>
  );
}

/**
 * Deep-link launcher: tiap baris menampilkan tujuan persis untuk ticker dan wallet aktif.
 * Tekan g lalu huruf di kiri baris untuk membukanya dari mana saja.
 */
export function LauncherTable() {
  const { state, asset, run } = useTerminal();
  const rows = TOOLS.map((tool) => ({ tool, link: tool.resolve({ asset, wallet: state.wallet }) }));
  const count = (mode: LinkMode) => rows.filter((r) => r.link.mode === mode).length;

  const open = (tool: Tool) => (e: MouseEvent<HTMLAnchorElement>) => {
    // Klik dengan pengubah (tab baru, jendela baru) dibiarkan ke browser.
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    run({ type: "open", toolId: tool.id });
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    const links = Array.from(e.currentTarget.querySelectorAll<HTMLAnchorElement>("[data-row]"));
    const at = links.findIndex((el) => el === document.activeElement);
    const next = links[Math.min(links.length - 1, Math.max(0, at + step))];
    if (next) {
      e.preventDefault();
      next.focus();
    }
  };

  return (
    <section aria-label="Launcher" className="panel min-w-0">
      <h2 className="panel-title">
        <span>Launcher</span>
        <span className="panel-meta">
          g lalu huruf: <span className="text-tick">{count("ticker")} ke {asset.symbol}</span>,{" "}
          <span className="text-wallet">{count("wallet")} wallet</span>, {count("home")} beranda
        </span>
      </h2>
      <div
        onKeyDown={onKeyDown}
        className="grid grid-flow-row grid-cols-1 gap-px bg-line sm:grid-cols-2 2xl:grid-cols-4"
      >
        {rows.map(({ tool, link }) => (
          <Row key={tool.id} tool={tool} link={link} onOpen={open(tool)} />
        ))}
      </div>
    </section>
  );
}
