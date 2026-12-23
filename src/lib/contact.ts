/** Kontak dan aturan refund yang tampil di /harga dan /terms. Isi lewat env agar tidak tertanam di repo publik. */
export const contactEmail = () => process.env.CONTACT_EMAIL?.trim() ?? "";
export const contactWhatsapp = () => (process.env.CONTACT_WHATSAPP ?? "").replace(/\D/g, "");

export const REFUND_POLICY =
  "Pembayaran tidak dapat dikembalikan setelah akses aktif. Pengecualian: akses gagal aktif setelah pembayaran berhasil, atau pembayaran terpotong dua kali. Dalam kasus itu, hubungi kami beserta bukti bayar untuk pengembalian dana atau penambahan masa aktif.";
