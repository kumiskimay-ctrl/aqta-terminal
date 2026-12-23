import { INSTAGRAM } from "@/lib/contact";

export function Contact() {
  return (
    <p>
      Instagram:{" "}
      <a className="text-tick underline" href={INSTAGRAM.url} target="_blank" rel="noreferrer">
        @{INSTAGRAM.handle}
      </a>
    </p>
  );
}
