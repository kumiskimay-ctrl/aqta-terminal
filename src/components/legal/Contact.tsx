import { contactEmail, contactWhatsapp } from "@/lib/contact";

export function Contact() {
  const email = contactEmail();
  const wa = contactWhatsapp();
  if (!email && !wa) return <p>Kontak pengelola belum diisi.</p>;
  return (
    <ul>
      {email && <li>Email: <a className="text-tick underline" href={`mailto:${email}`}>{email}</a></li>}
      {wa && <li>WhatsApp: <a className="text-tick underline" href={`https://wa.me/${wa}`}>+{wa}</a></li>}
    </ul>
  );
}
