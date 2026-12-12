"use client";
import { Eye, EyeOff } from "lucide-react";
import { useSyncExternalStore } from "react";

const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
};
const read = () => document.documentElement.hasAttribute("data-private");

function toggle() {
  const hide = !read();
  document.documentElement.toggleAttribute("data-private", hide);
  try {
    if (hide) localStorage.setItem("private", "1");
    else localStorage.removeItem("private");
  } catch {}
  listeners.forEach((fn) => fn());
}

export function PrivacyToggle() {
  const hidden = useSyncExternalStore(subscribe, read, () => false);
  const label = hidden ? "Tampilkan nominal" : "Sembunyikan nominal";
  return (
    <button type="button" onClick={toggle} aria-label={label} aria-pressed={hidden} title={label}
      className="grid size-11 shrink-0 place-items-center rounded-lg text-muted hover:bg-hover hover:text-foreground md:size-9">
      {hidden ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
    </button>
  );
}
