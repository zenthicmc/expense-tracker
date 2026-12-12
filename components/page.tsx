import type { ReactNode } from "react";
import { PrivacyToggle } from "./privacy";
import { AddButton, SearchBox } from "./shell";

export function Page({ title, actions, children }: { title: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-7xl px-4 pt-4 pb-28 md:px-8 md:pt-6 md:pb-12">
      <header className="mb-5 flex min-h-11 items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight md:text-2xl">{title}</h1>
        <div className="flex items-center gap-2">
          {actions}
          <PrivacyToggle />
          <SearchBox />
          <AddButton />
        </div>
      </header>
      {children}
    </div>
  );
}
