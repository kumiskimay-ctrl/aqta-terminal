"use client";

import { useRouter } from "next/navigation";
import { useCallback } from "react";
import { registerAssets, coinsToAssets } from "@/lib/assets";
import { useTerminal } from "@/lib/store";

/** Buka halaman detail koin dan jadikan ticker aktif. */
export function useCoinNav() {
  const router = useRouter();
  const { run } = useTerminal();
  return useCallback(
    (coin: { id: string; symbol: string; name: string }) => {
      registerAssets(coinsToAssets([coin]));
      run({ type: "setTicker", symbol: coin.symbol });
      router.push(`/coin/${coin.id}`);
    },
    [router, run],
  );
}
