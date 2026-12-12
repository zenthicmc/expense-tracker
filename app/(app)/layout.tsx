import { Suspense } from "react";
import { BottomNav, Sidebar } from "@/components/shell";
import { ThemeSync } from "@/components/theme";
import { TxDialog } from "@/components/tx/tx-dialog";
import { getFormOptions } from "@/lib/options";

async function TxDialogLoader() {
  return <TxDialog options={await getFormOptions()} />;
}

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="md:flex">
      <ThemeSync />
      <Suspense fallback={<div className="hidden w-60 shrink-0 border-r md:block collapsed:w-[4.25rem]" />}><Sidebar /></Suspense>
      <main className="min-w-0 flex-1">{children}</main>
      <Suspense><BottomNav /></Suspense>
      <Suspense><TxDialogLoader /></Suspense>
    </div>
  );
}
