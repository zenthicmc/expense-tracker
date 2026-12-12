"use client";
import { useState, useTransition } from "react";
import { saveSettings } from "@/app/actions/settings";
import { formatDate, periodOf, periodRange } from "@/lib/dates";
import { Field, Notice, Select } from "../ui";

export function MonthStartForm({ initial, today }: { initial: number; today: string }) {
  const [day, setDay] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const range = periodRange(periodOf(today, day), day);
  return (
    <div className="max-w-md space-y-3">
      <Field label="Bulan dimulai tanggal" hint={pending ? "Menyimpan…" : `Bulan ini: ${formatDate(range.from)} – ${formatDate(range.to)}`}>
        <Select value={day} disabled={pending} onChange={(e) => {
          const next = Number(e.target.value);
          const before = day;
          setDay(next);
          start(async () => {
            const r = await saveSettings({ monthStartDay: next });
            setError(r.ok ? null : r.error);
            if (!r.ok) setDay(before);
          });
        }}>
          {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => <option key={d} value={d}>{d === 1 ? "1 (sesuai kalender)" : d}</option>)}
        </Select>
      </Field>
      {error && <Notice tone="negative">{error}</Notice>}
    </div>
  );
}
