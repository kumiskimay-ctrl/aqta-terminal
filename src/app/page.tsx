import { ChartPanel } from "@/components/ChartPanel";
import { ContextPanel } from "@/components/ContextPanel";
import { LauncherTable } from "@/components/LauncherTable";
import { NewsPanel } from "@/components/NewsPanel";

/** Tiga kolom: konteks dan watchlist, chart dan launcher, berita. */
export default function LaunchpadPage() {
  return (
    <div className="grid grid-cols-1 gap-1.5 p-1.5 lg:h-full lg:grid-cols-[minmax(0,1fr)_21rem] xl:grid-cols-[15rem_minmax(0,1fr)_23rem]">
      <div className="order-2 min-h-0 lg:col-span-2 xl:order-none xl:col-span-1 xl:flex xl:flex-col">
        <ContextPanel />
      </div>
      <div className="order-1 grid min-h-0 grid-rows-[70dvh_auto] gap-1.5 lg:order-none lg:grid-rows-[minmax(0,1fr)_auto]">
        <ChartPanel />
        <LauncherTable />
      </div>
      <div className="order-3 flex h-[80dvh] min-h-0 flex-col lg:order-none lg:h-auto">
        <NewsPanel />
      </div>
    </div>
  );
}
