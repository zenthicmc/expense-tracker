"use client";
import { Button, Empty } from "@/components/ui";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <Empty title="Halaman gagal dimuat" action={<Button variant="primary" onClick={reset}>Coba lagi</Button>}>
      Data Anda aman. Periksa koneksi lalu coba lagi.
    </Empty>
  );
}
