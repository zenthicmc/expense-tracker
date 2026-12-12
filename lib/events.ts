import type { TxRow } from "./services/transactions";

/** Membuka dialog transaksi dari mana saja. Tanpa isi berarti transaksi baru. */
export const TX_EVENT = "keuangan:transaksi";

export function openTxDialog(tx?: TxRow) {
  window.dispatchEvent(new CustomEvent<TxRow | undefined>(TX_EVENT, { detail: tx }));
}
