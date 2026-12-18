"use client";

import { useEffect, useState } from "react";
import { LoadFailed, Loading, useErrorText, useLoad } from "@/components/admin/Load";
import { AdminHeader, Card, Table, Td, Th, statusTone } from "@/components/admin/Shell";
import { AddSource, EditSource } from "@/components/admin/KbSourceForms";
import { Button } from "@/components/ui/Button";
import { Badge, EmptyState, Notice } from "@/components/ui/Display";
import { deleteKbSource, getKbSource, getKbSources, reprocessKbSource, updateKbSource } from "@/lib/api";
import { cropName } from "@/lib/data";
import { useT } from "@/lib/i18n";
import type { KbSourceDetail, KbSourceKind, KbSourceRow } from "@/lib/rag-types";

const KIND: Record<KbSourceKind, { bn: string; en: string }> = {
  text: { bn: "লেখা", en: "Text" },
  pdf: { bn: "PDF", en: "PDF" },
  docx: { bn: "Word", en: "Word" },
  image: { bn: "ছবি", en: "Image" },
};

const POLL_MS = 3000;

/** Files, texts and images the farmers' AI assistant answers from (RAG). */
export default function KbSourcesPage() {
  const { t, n, date } = useT();
  const errorText = useErrorText();
  const res = useLoad(() => getKbSources(), []);
  const { setData } = res;
  const [open, setOpen] = useState<KbSourceDetail | null>(null);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const rows = res.data ?? [];
  const processing = rows.some((r) => r.status === "processing");

  // Processing runs on the server after the upload: refresh until every source is done.
  useEffect(() => {
    if (!processing) return;
    const timer = setInterval(() => {
      getKbSources().then(setData, () => undefined);
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [processing, setData]);

  const put = (row: KbSourceRow) => setData((list) => list?.map((r) => (r.id === row.id ? row : r)));

  const run = async (id: string, fn: () => Promise<void>) => {
    setError("");
    setBusyId(id);
    try {
      await fn();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusyId("");
    }
  };

  const remove = (r: KbSourceRow) => {
    if (!window.confirm(t(`"${r.title}" মুছে ফেলবেন? ফেরত আনা যাবে না।`, `Delete "${r.title}"? This can't be undone.`))) return;
    void run(r.id, async () => {
      await deleteKbSource(r.id);
      setData((list) => list?.filter((x) => x.id !== r.id));
      setOpen((o) => (o?.id === r.id ? null : o));
    });
  };

  return (
    <div>
      <AdminHeader
        title={t("এআই-এর তথ্যসূত্র", "AI knowledge sources")}
        description={t(
          "এখানে ফাইল, লেখা বা ছবি দিলে কৃষকের এআই সহকারী তা থেকে উত্তর দেয়। কৃষক উত্তরের নিচে শিরোনামটি দেখতে পান।",
          "The farmers' AI assistant answers from the files, texts and images you add here. Farmers see the title under the answer.",
        )}
      />

      <AddSource onAdded={(row) => setData((list) => [row, ...(list ?? [])])} />

      {error ? (
        <Notice tone="alarm" className="mb-5">
          {error}
        </Notice>
      ) : null}

      {open ? (
        <EditSource
          key={open.id}
          source={open}
          onClose={() => setOpen(null)}
          onSaved={(row) => {
            put(row);
            setOpen(null);
          }}
        />
      ) : null}

      {res.error ? <LoadFailed error={res.error} onRetry={() => void res.reload()} /> : null}
      {res.loading ? <Loading rows={3} /> : null}

      {res.data && rows.length === 0 ? (
        <Card>
          <EmptyState icon="book" title={t("এখনো কোনো তথ্যসূত্র নেই", "No sources yet")} body={t("উপরের ফর্ম থেকে প্রথমটি যোগ করুন।", "Add the first one with the form above.")} />
        </Card>
      ) : null}

      {rows.length ? (
        <Card>
          <Table>
            <thead>
              <tr>
                <Th>{t("শিরোনাম", "Title")}</Th>
                <Th>{t("ধরন", "Type")}</Th>
                <Th>{t("ফসল", "Crop")}</Th>
                <Th>{t("অবস্থা", "Status")}</Th>
                <Th>{t("এআই ব্যবহার করে", "Used by AI")}</Th>
                <Th>{t("যোগ করেছেন", "Added by")}</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const busy = busyId === r.id;
                return (
                  <tr key={r.id} className="hover:bg-mist/60">
                    <Td className="max-w-72 font-medium [overflow-wrap:anywhere]">
                      {r.title}
                      {r.error ? <span className="mt-0.5 block text-xs font-normal text-alarm">{r.error}</span> : null}
                      {r.stale ? (
                        <span className="mt-0.5 block text-xs font-normal text-sun">
                          {t("অন্য এআই মডেলে তৈরি। আবার প্রক্রিয়া করুন।", "Indexed with another AI model. Process it again.")}
                        </span>
                      ) : null}
                    </Td>
                    <Td className="text-ink-2">{t(KIND[r.kind])}</Td>
                    <Td className="text-ink-2">{r.crop ? t(cropName(r.crop)) : t("সব", "Any")}</Td>
                    <Td>
                      {r.status === "processing" ? (
                        <Badge tone="sun" icon="clock">
                          {t("প্রক্রিয়া চলছে", "Processing")}
                        </Badge>
                      ) : r.status === "failed" ? (
                        <Badge tone={statusTone("FAILED")}>{t("ব্যর্থ", "Failed")}</Badge>
                      ) : (
                        <Badge tone="leaf">{t(`প্রস্তুত, ${n(r.chunks)} অংশ`, `Ready, ${r.chunks} ${r.chunks === 1 ? "part" : "parts"}`)}</Badge>
                      )}
                    </Td>
                    <Td>
                      <input
                        type="checkbox"
                        checked={r.enabled}
                        disabled={busy}
                        aria-label={t(`এআই ব্যবহার করবে: ${r.title}`, `Used by AI: ${r.title}`)}
                        onChange={(e) => {
                          const enabled = e.target.checked;
                          void run(r.id, async () => put(await updateKbSource(r.id, { enabled })));
                        }}
                        className="h-5 w-5 accent-leaf-600"
                      />
                    </Td>
                    <Td className="text-ink-2">
                      {r.by}
                      <span className="block text-xs text-ink-3">{date(r.updatedAt)}</span>
                    </Td>
                    <Td>
                      <div className="flex justify-end gap-1">
                        {r.status === "failed" || r.stale ? (
                          <Button size="sm" variant="soft" icon="refresh" disabled={busy} onClick={() => void run(r.id, async () => put(await reprocessKbSource(r.id)))}>
                            {t("আবার", "Retry")}
                          </Button>
                        ) : null}
                        {r.status !== "processing" ? (
                          <Button size="sm" variant="ghost" icon="edit" className="whitespace-nowrap" disabled={busy} onClick={() => void run(r.id, async () => setOpen(await getKbSource(r.id)))}>
                            {t("লেখা দেখুন", "View text")}
                          </Button>
                        ) : null}
                        <Button size="sm" variant="danger" disabled={busy} onClick={() => remove(r)}>
                          {t("মুছুন", "Delete")}
                        </Button>
                      </div>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        </Card>
      ) : null}
    </div>
  );
}
