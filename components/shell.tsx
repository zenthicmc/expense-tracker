"use client";
import { ArrowLeftRight, Coins, LayoutDashboard, Menu, PanelLeft, Plus, Search, Settings, Upload, Wallet } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { openTxDialog } from "@/lib/events";
import { Dialog } from "./dialog";
import { ThemeToggle } from "./theme";
import { Button } from "./ui";

const NAV = [
  { href: "/", label: "Dasbor", icon: LayoutDashboard },
  { href: "/transaksi", label: "Transaksi", icon: ArrowLeftRight },
  { href: "/impor", label: "Impor", icon: Upload },
  { href: "/rekening", label: "Rekening", icon: Wallet },
  { href: "/portofolio", label: "Portofolio", icon: Coins },
  { href: "/pengaturan", label: "Pengaturan", icon: Settings },
];
const isActive = (path: string, href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`));

function toggleSidebar() {
  const root = document.documentElement;
  const collapsed = root.getAttribute("data-sidebar") !== "collapsed";
  if (collapsed) root.setAttribute("data-sidebar", "collapsed");
  else root.removeAttribute("data-sidebar");
  try { localStorage.setItem("sidebar", collapsed ? "collapsed" : "open"); } catch {}
}

export function Sidebar() {
  const path = usePathname();
  return (
    <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r bg-card p-3 transition-[width] md:flex collapsed:w-[4.25rem]">
      <div className="mb-4 flex h-10 items-center justify-between pl-2 collapsed:justify-center collapsed:pl-0">
        <span className="text-base font-semibold tracking-tight collapsed:hidden">Keuangan</span>
        <button type="button" onClick={toggleSidebar} aria-label="Ciutkan atau lebarkan menu" className="grid size-9 place-items-center rounded-lg text-muted hover:bg-hover hover:text-foreground">
          <PanelLeft className="size-4" />
        </button>
      </div>
      <nav aria-label="Menu utama" className="flex-1 space-y-1">
        {NAV.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} title={label} aria-current={isActive(path, href) ? "page" : undefined}
            className={cn("flex h-9 items-center gap-3 rounded-lg px-2.5 font-medium transition-colors collapsed:justify-center",
              isActive(path, href) ? "bg-accent/10 text-accent" : "text-muted hover:bg-hover hover:text-foreground")}>
            <Icon className="size-4 shrink-0" /><span className="collapsed:hidden">{label}</span>
          </Link>
        ))}
      </nav>
      <ThemeToggle className="collapsed:flex-col" />
    </aside>
  );
}

export function BottomNav() {
  const path = usePathname();
  // Menyimpan alamat saat menu dibuka, sehingga menu otomatis tertutup begitu pindah halaman.
  const [openAt, setOpenAt] = useState<string | null>(null);
  const item = (active: boolean) => cn("flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium", active ? "text-accent" : "text-muted");
  const link = (i: number) => {
    const { href, label, icon: Icon } = NAV[i];
    return (
      <Link href={href} aria-current={isActive(path, href) ? "page" : undefined} className={item(isActive(path, href))}>
        <Icon className="size-5" />{label}
      </Link>
    );
  };
  return (
    <>
      <nav aria-label="Menu utama" className="fixed inset-x-0 bottom-0 z-20 flex border-t bg-card pb-[env(safe-area-inset-bottom)] md:hidden">
        {link(0)}
        {link(1)}
        <div className="grid flex-1 place-items-center">
          <button type="button" onClick={() => openTxDialog()} aria-label="Tambah transaksi" className="grid size-12 place-items-center rounded-full bg-accent text-accent-foreground">
            <Plus className="size-6" />
          </button>
        </div>
        {link(2)}
        <button type="button" onClick={() => setOpenAt(path)} className={item(NAV.slice(3).some((n) => isActive(path, n.href)))}>
          <Menu className="size-5" />Lainnya
        </button>
      </nav>
      <Dialog open={openAt === path} onClose={() => setOpenAt(null)} title="Lainnya">
        <div className="space-y-4">
          <div>
            {NAV.slice(3).map(({ href, label, icon: Icon }) => (
              <Link key={href} href={href} onClick={() => setOpenAt(null)} className="flex min-h-12 items-center gap-3 rounded-lg px-2 text-base font-medium hover:bg-hover">
                <Icon className="size-5 text-muted" />{label}
              </Link>
            ))}
          </div>
          <ThemeToggle labels />
        </div>
      </Dialog>
    </>
  );
}

export function AddButton() {
  return (
    <Button variant="primary" onClick={() => openTxDialog()} className="hidden md:inline-flex">
      <Plus />Tambah
    </Button>
  );
}

export function SearchBox() {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        ref.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <form action="/transaksi" role="search" className="relative hidden lg:block">
      <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted" />
      <input ref={ref} name="q" aria-label="Cari transaksi" placeholder="Cari transaksi" className="h-9 w-56 rounded-lg border bg-card pr-12 pl-9 placeholder:text-muted" />
      <kbd className="pointer-events-none absolute top-2 right-2.5 rounded border px-1 font-sans text-xs text-muted">⌘K</kbd>
    </form>
  );
}
