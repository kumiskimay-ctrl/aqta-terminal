"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** Tolak nilai tersimpan yang bentuknya beda dari nilai awal (mis. objek di kunci yang seharusnya array), supaya tidak memicu crash. */
function fit<T>(parsed: unknown, initial: T): T {
  if (Array.isArray(initial) !== Array.isArray(parsed)) return initial;
  if (parsed === null || typeof parsed !== typeof initial) return initial;
  return parsed as T;
}

/** State yang tersimpan di localStorage dan tersinkron antar komponen/tab browser. Aman untuk SSR. */
export function useLocal<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(initial);
  const ready = useRef(false);
  const initialRef = useRef(initial);

  useEffect(() => {
    const read = () => {
      try {
        const raw = localStorage.getItem(key);
        setValue(raw ? fit(JSON.parse(raw), initialRef.current) : initialRef.current);
      } catch {
        setValue(initialRef.current);
      }
    };
    read();
    ready.current = true;
    const onChange = (e: Event) => {
      if ((e as CustomEvent<string>).detail === key || (e as StorageEvent).key === key) read();
    };
    window.addEventListener("aqta:local", onChange);
    window.addEventListener("storage", onChange);
    return () => {
      window.removeEventListener("aqta:local", onChange);
      window.removeEventListener("storage", onChange);
    };
  }, [key]);

  const set = useCallback(
    (next: T | ((prev: T) => T)) => {
      let computed!: T;
      try {
        const raw = localStorage.getItem(key);
        const prev = raw ? fit(JSON.parse(raw), initialRef.current) : initialRef.current;
        computed = typeof next === "function" ? (next as (p: T) => T)(prev) : next;
        localStorage.setItem(key, JSON.stringify(computed));
      } catch {
        computed = typeof next === "function" ? (next as (p: T) => T)(initialRef.current) : next;
      }
      setValue(computed);
      window.dispatchEvent(new CustomEvent("aqta:local", { detail: key }));
    },
    [key],
  );

  return [value, set] as const;
}
