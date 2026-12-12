import Link from "next/link";
import { formatDate } from "@/lib/dates";
import type { listImports } from "@/lib/services/imports";
import { Badge } from "../ui";

export function ReconcileBadge({ status }: { status: "cocok" | "belum_cocok" | "tidak_bisa_dicek" }) {
  if (status === "cocok") return <Badge tone="positive">Saldo cocok</Badge>;
  if (status === "belum_cocok") return <Badge tone="warning">Saldo belum cocok</Badge>;
  return <Badge>Saldo tidak bisa dicek</Badge>;
}

export function ImportList({ imports }: { imports: Awaited<ReturnType<typeof listImports>> }) {
  return (
    <ul className="divide-y border-t">
      {imports.map(({ batch, accountName }) => (
        <li key={batch.id}>
          <Link href={`/impor/${batch.id}`} className="flex min-h-14 flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-hover md:px-5">
            <span className="min-w-0 flex-1 basis-56">
              <span className="block truncate font-medium">{accountName} · {formatDate(batch.periodStart)} – {formatDate(batch.periodEnd)}</span>
              <span className="block truncate text-xs text-muted">{batch.insertedCount} ditambah, {batch.mergedCount} digabung, {batch.skippedCount} dilewati · {batch.fileName}</span>
            </span>
            <ReconcileBadge status={batch.status} />
          </Link>
        </li>
      ))}
    </ul>
  );
}
