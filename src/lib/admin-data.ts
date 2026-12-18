/*
  Type-only re-export kept for the server services that import their response types from
  "@/lib/admin-data" (src/server/services/admin*.ts, alerts.ts). The mock arrays are gone:
  pages load everything from /api/admin/*. New code imports from "./admin-types".
*/
export type { AlertItem, DealerRow, LedgerRow, LogEntry, ReviewItem, SubRow } from "./admin-types";
