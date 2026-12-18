"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LoadFailed, Loading } from "@/components/admin/Load";
import { AdminHeader, Card, Table, Td, Th, statusTone } from "@/components/admin/Shell";
import { Button } from "@/components/ui/Button";
import { Badge, EmptyState } from "@/components/ui/Display";
import { Segmented } from "@/components/ui/Form";
import type { LogEntry, LogFilter } from "@/lib/admin-types";
import { getLiveLog } from "@/lib/api";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";

type Filter = LogFilter;

const POLL_MS = 3000;
const KEEP = 200;

/** Every Applink request and callback, numbers masked (SRS ADM-2). */
export default function LiveLogPage() {
  const { t, n } = useT();
  /** undefined = first load */
  const [rows, setRows] = useState<LogEntry[] | undefined>(undefined);
  const [paused, setPaused] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const [error, setError] = useState<unknown>(null);
  /** ids that arrived by polling (highlighted) */
  const fresh = useRef(new Set<string>());

  // First page for this filter (newest first, max 100).
  const loadFirst = useCallback(async (f: Filter) => {
    setRows(undefined);
    setError(null);
    fresh.current.clear();
    try {
      setRows(await getLiveLog(f));
    } catch (e) {
      setError(e);
    }
  }, []);

  useEffect(() => {
    void loadFirst(filter);
  }, [filter, loadFirst]);

  // Poll every 3 s for rows newer than the newest one shown, while not paused.
  useEffect(() => {
    if (paused || rows === undefined) return;
    let live = true;
    const id = window.setInterval(async () => {
      const after = rows[0]?.at;
      try {
        const next = await getLiveLog(filter, after);
        if (!live || next.length === 0) return;
        setError(null);
        setRows((cur) => {
          const have = new Set((cur ?? []).map((x) => x.id));
          const add = next.filter((x) => !have.has(x.id));
          add.forEach((x) => fresh.current.add(x.id));
          return [...add, ...(cur ?? [])].slice(0, KEEP);
        });
      } catch (e) {
        if (live) setError(e);
      }
    }, POLL_MS);
    return () => {
      live = false;
      window.clearInterval(id);
    };
  }, [paused, rows, filter]);

  const visible = rows ?? [];
  const errors = visible.filter((r) => r.status.startsWith("E")).length;

  return (
    <div>
      <AdminHeader
        title={t("লাইভ Applink লগ", "Live Applink log")}
        description={t(
          "প্রতিটি অনুরোধ ও কলব্যাক। নম্বর মাস্ক করা; সাবস্ক্রিপশন নোটিফাইয়ের বডি কখনো লগ হয় না।",
          "Every request and callback. Numbers are masked; subscription notify bodies are never logged.",
        )}
        actions={
          <Button size="sm" variant={paused ? "primary" : "secondary"} icon={paused ? "refresh" : "clock"} onClick={() => setPaused((p) => !p)}>
            {paused ? t("আবার চালু", "Resume") : t("থামান", "Pause")}
          </Button>
        }
      />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Segmented<Filter>
          label={t("API ফিল্টার", "API filter")}
          size="sm"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: t("সব", "All") },
            { value: "caas", label: "CaaS" },
            { value: "sms", label: "SMS" },
            { value: "ussd", label: "USSD" },
            { value: "sub", label: t("OTP ও সাবস্ক্রিপশন", "OTP and subscription") },
          ]}
        />
        <p className="flex items-center gap-2 text-sm text-ink-3">
          {!paused ? <span className="live-dot h-2 w-2 rounded-full bg-leaf-500" /> : null}
          {t(`${n(visible.length)}টি ইভেন্ট, ${n(errors)}টি ত্রুটি`, `${visible.length} events, ${errors} errors`)}
        </p>
      </div>
      {error ? <LoadFailed className="mb-4 space-y-3" error={error} onRetry={() => void loadFirst(filter)} /> : null}
      {rows === undefined && !error ? (
        <Loading rows={5} />
      ) : rows && rows.length === 0 ? (
        <EmptyState icon="activity" title={t("এখনো কোনো ইভেন্ট নেই", "No events yet")} />
      ) : rows ? (
      <Card>
        <Table>
          <thead>
            <tr>
              <Th>{t("সময়", "Time")}</Th>
              <Th>{t("দিক", "Dir")}</Th>
              <Th>API</Th>
              <Th>{t("নম্বর", "Number")}</Th>
              <Th>{t("স্ট্যাটাস", "Status")}</Th>
              <Th className="text-right">ms</Th>
              <Th>{t("নোট", "Note")}</Th>
            </tr>
          </thead>
          <tbody>
            {visible.map((r) => (
              <tr key={r.id} className={cn(fresh.current.has(r.id) && "row-new")}>
                <Td className="whitespace-nowrap tabular-nums text-ink-2">{new Date(r.at).toLocaleTimeString("en-GB")}</Td>
                <Td>
                  <span className={cn("text-xs font-medium", r.dir === "out" ? "text-ink-2" : "text-leaf-700")}>{r.dir === "out" ? "→ Applink" : "← Applink"}</span>
                </Td>
                <Td className="font-mono text-[0.8rem]">{r.api}</Td>
                <Td className="tabular-nums">{r.msisdn}</Td>
                <Td>
                  <Badge tone={statusTone(r.status)}>{r.status}</Badge>
                </Td>
                <Td className="text-right tabular-nums text-ink-2">{r.ms ?? "—"}</Td>
                <Td className="text-ink-2">{r.note ?? ""}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
      ) : null}
    </div>
  );
}
