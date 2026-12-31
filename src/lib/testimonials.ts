/** Testimoni pengguna sungguhan. Isi hanya ucapan yang benar-benar disampaikan orangnya dan sudah diizinkan untuk dipublikasikan. Bila kosong, bagian testimoni tidak ditampilkan. */
export type Testimonial = { name: string; role: string; quote: string };

export const TESTIMONIALS: Testimonial[] = [];

/** Catatan dari pembuat. Teks ini bisa diganti kapan saja oleh pemilik. */
export const FOUNDER = {
  name: "Pembuat AQUANT CORE",
  role: "Trader aktif yang memakai terminalnya sendiri",
  quote:
    "Saya membuat AQUANT CORE karena membaca pasar tidak seharusnya membingungkan. Angka yang tampil berasal dari data pasar nyata. Yang belum terbukti diberi label belum terbukti, dan langganan tidak pernah menagih otomatis.",
};
