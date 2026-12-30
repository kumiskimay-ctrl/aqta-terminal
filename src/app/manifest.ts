import type { MetadataRoute } from "next";

/** Manifest aplikasi: memungkinkan "Pasang aplikasi" di Android/desktop, sehingga notifikasi tampil dengan nama dan ikon AQUANT CORE, bukan "Chrome". */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "AQUANT CORE",
    short_name: "AQUANT",
    description: "Terminal riset kripto dan saham Indonesia",
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#0b0e11",
    theme_color: "#0b0e11",
    lang: "id",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
