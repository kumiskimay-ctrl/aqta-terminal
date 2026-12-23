import type { MarketRow } from "@/lib/types";
import { cached, failure, getJson, peek } from "@/server/cache";
import { GECKO, geckoHeaders } from "@/server/sources";

/** Profil lengkap satu koin: harga, supply, ATH/ATL, deskripsi, link, kontrak, dan pasar bursa. Cache 2 menit. */
export const dynamic = "force-dynamic";

export interface CoinTicker {
  exchange: string;
  pair: string;
  price: number;
  volume: number;
  spread: number | null;
  trust: string | null;
  url: string | null;
}

export interface CoinDetail {
  at: number;
  stale: boolean;
  id: string;
  symbol: string;
  name: string;
  image: string | null;
  rank: number | null;
  categories: string[];
  description: string;
  genesis: string | null;
  hashing: string | null;
  links: { label: string; url: string }[];
  contracts: { chain: string; address: string }[];
  sentimentUp: number | null;
  watchers: number | null;
  m: {
    price: number | null;
    high24h: number | null;
    low24h: number | null;
    mcap: number | null;
    fdv: number | null;
    volume: number | null;
    tvl: number | null;
    circulating: number | null;
    total: number | null;
    max: number | null;
    ath: number | null;
    athDate: string | null;
    athChange: number | null;
    atl: number | null;
    atlDate: string | null;
    atlChange: number | null;
    ch: Record<"1h" | "24h" | "7d" | "14d" | "30d" | "60d" | "200d" | "1y", number | null>;
    mcapCh24h: number | null;
  };
  tickers: CoinTicker[];
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id: raw } = await params;
  const id = raw.toLowerCase().replace(/[^a-z0-9-]/g, "");
  if (!id) return Response.json({ error: "ID koin tidak sah" }, { status: 400 });
  try {
    const { value, at, stale } = await cached(`coin:${id}`, 120_000, async () => {
      const d = await getJson<any>(
        `${GECKO}/coins/${id}?localization=false&tickers=true&market_data=true&community_data=false&developer_data=false&sparkline=false`,
        { headers: geckoHeaders() },
      );
      const md = d.market_data ?? {};
      const u = (o: any) => (o && typeof o.usd === "number" ? o.usd : null);
      const links: { label: string; url: string }[] = [];
      const add = (label: string, url: unknown) => {
        if (typeof url === "string" && /^https?:\/\//.test(url)) links.push({ label, url });
      };
      add("Website", d.links?.homepage?.[0]);
      add("Whitepaper", d.links?.whitepaper);
      (d.links?.blockchain_site ?? []).filter(Boolean).slice(0, 3).forEach((url: string, i: number) => add(`Explorer ${i + 1}`, url));
      if (d.links?.twitter_screen_name) add("X / Twitter", `https://x.com/${d.links.twitter_screen_name}`);
      if (d.links?.telegram_channel_identifier) add("Telegram", `https://t.me/${d.links.telegram_channel_identifier}`);
      add("Reddit", d.links?.subreddit_url);
      add("GitHub", d.links?.repos_url?.github?.[0]);

      const tickers: CoinTicker[] = (d.tickers ?? [])
        .filter((t: any) => !t.is_anomaly && t.converted_volume?.usd > 0)
        .sort((a: any, b: any) => b.converted_volume.usd - a.converted_volume.usd)
        .slice(0, 30)
        .map((t: any) => ({
          exchange: t.market?.name ?? "?",
          pair: `${t.base}/${t.target}`.slice(0, 24),
          price: t.converted_last?.usd ?? t.last,
          volume: t.converted_volume.usd,
          spread: t.bid_ask_spread_percentage ?? null,
          trust: t.trust_score ?? null,
          url: t.trade_url ?? null,
        }));

      return {
        id: d.id,
        symbol: String(d.symbol ?? "").toUpperCase(),
        name: d.name,
        image: d.image?.large ?? null,
        rank: d.market_cap_rank ?? null,
        categories: (d.categories ?? []).filter(Boolean),
        description: String(d.description?.en ?? "").replace(/<[^>]+>/g, "").trim(),
        genesis: d.genesis_date ?? null,
        hashing: d.hashing_algorithm ?? null,
        links,
        contracts: Object.entries(d.platforms ?? {})
          .filter(([chain, address]) => chain && address)
          .map(([chain, address]) => ({ chain, address: String(address) })),
        sentimentUp: d.sentiment_votes_up_percentage ?? null,
        watchers: d.watchlist_portfolio_users ?? null,
        m: {
          price: u(md.current_price),
          high24h: u(md.high_24h),
          low24h: u(md.low_24h),
          mcap: u(md.market_cap),
          fdv: u(md.fully_diluted_valuation),
          volume: u(md.total_volume),
          tvl: u(md.total_value_locked),
          circulating: md.circulating_supply ?? null,
          total: md.total_supply ?? null,
          max: md.max_supply ?? null,
          ath: u(md.ath),
          athDate: md.ath_date?.usd ?? null,
          athChange: u(md.ath_change_percentage),
          atl: u(md.atl),
          atlDate: md.atl_date?.usd ?? null,
          atlChange: u(md.atl_change_percentage),
          ch: {
            "1h": u(md.price_change_percentage_1h_in_currency),
            "24h": u(md.price_change_percentage_24h_in_currency),
            "7d": u(md.price_change_percentage_7d_in_currency),
            "14d": u(md.price_change_percentage_14d_in_currency),
            "30d": u(md.price_change_percentage_30d_in_currency),
            "60d": u(md.price_change_percentage_60d_in_currency),
            "200d": u(md.price_change_percentage_200d_in_currency),
            "1y": u(md.price_change_percentage_1y_in_currency),
          },
          mcapCh24h: md.market_cap_change_percentage_24h ?? null,
        },
        tickers,
      };
    });
    return Response.json({ ...value, at, stale } satisfies CoinDetail);
  } catch (error) {
    // Sumber menolak (mis. 429) dan koin ini belum pernah dimuat: tampilkan ringkasan dari daftar pasar terakhir.
    const row = (await peek<MarketRow[]>("markets300"))?.value.find((r) => r.id === id);
    if (row) {
      const at = (await peek<MarketRow[]>("markets300"))!.at;
      const nul = null;
      return Response.json({
        at, stale: true, id: row.id, symbol: row.symbol.toUpperCase(), name: row.name, image: row.image ?? nul, rank: row.rank,
        categories: [], description: "Rincian lengkap sedang dimuat ulang dari sumber. Yang tampil adalah ringkasan pasar terakhir.", genesis: nul, hashing: nul,
        links: [], contracts: [], sentimentUp: nul, watchers: nul,
        m: {
          price: row.price, high24h: nul, low24h: nul, mcap: row.mcap, fdv: row.fdv ?? nul, volume: row.volume, tvl: nul,
          circulating: row.circulating ?? nul, total: nul, max: row.maxSupply ?? nul, ath: row.ath ?? nul, athDate: nul, athChange: row.athChange ?? nul,
          atl: nul, atlDate: nul, atlChange: nul,
          ch: { "1h": row.ch1h, "24h": row.ch24h, "7d": row.ch7d, "14d": nul, "30d": row.ch30d ?? nul, "60d": nul, "200d": nul, "1y": row.ch1y ?? nul },
          mcapCh24h: nul,
        },
        tickers: [],
      } satisfies CoinDetail);
    }
    return failure(error);
  }
}
