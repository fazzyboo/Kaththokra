"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useErrorText } from "@/components/admin/Load";
import { Card } from "@/components/admin/Shell";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Display";
import { Field, Segmented, Select, TextArea, TextInput } from "@/components/ui/Form";
import { addKbSource, kbSourceFileUrl, updateKbSource } from "@/lib/api";
import { CROPS } from "@/lib/data";
import { useT } from "@/lib/i18n";
import { KB_FILE_ACCEPT, KB_FILE_MAX_BYTES, KB_PDF_MAX_PAGES, KB_TEXT_MAX_CHARS } from "@/lib/rag-types";
import type { KbSourceDetail, KbSourceRow } from "@/lib/rag-types";
import type { CropId } from "@/lib/types";

export function AddSource({ onAdded }: { onAdded: (row: KbSourceRow) => void }) {
  const { t, n } = useT();
  const errorText = useErrorText();
  const [mode, setMode] = useState<"file" | "text">("file");
  const [title, setTitle] = useState("");
  const [crop, setCrop] = useState<CropId | "">("");
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 2) return setError(t("একটি শিরোনাম দিন।", "Enter a title."));
    if (mode === "file" && !file) return setError(t("একটি ফাইল বাছুন।", "Choose a file."));
    if (mode === "file" && file && file.size > KB_FILE_MAX_BYTES) return setError(t("ফাইল সর্বোচ্চ ৪ MB হতে পারে।", "Files can be 4 MB at most."));
    if (mode === "text" && !text.trim()) return setError(t("লেখাটি দিন।", "Enter the text."));
    setError("");
    setBusy(true);
    try {
      onAdded(await addKbSource({ title: title.trim(), crop: crop || null, ...(mode === "file" ? { file: file! } : { text }) }));
      setTitle("");
      setText("");
      setFile(null);
      if (fileRef.current) fileRef.current.value = "";
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title={t("নতুন তথ্যসূত্র", "Add a source")} className="mb-6">
      <form onSubmit={submit} className="space-y-4 px-5 pb-5 pt-3">
        <Segmented
          label={t("ধরন", "Type")}
          value={mode}
          onChange={setMode}
          options={[
            { value: "file", label: t("ফাইল বা ছবি", "File or image") },
            { value: "text", label: t("লেখা", "Text") },
          ]}
        />
        <div className="grid gap-4 md:grid-cols-[1fr_14rem]">
          <Field htmlFor="src-title" label={t("শিরোনাম", "Title")}>
            <TextInput
              id="src-title"
              value={title}
              maxLength={200}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t("যেমন: ব্রি ধান রোগ নির্দেশিকা ২০২৫", "e.g. BRRI rice disease guide 2025")}
            />
          </Field>
          <Field htmlFor="src-crop" label={t("ফসল", "Crop")}>
            <Select id="src-crop" value={crop} onChange={(e) => setCrop(e.target.value as CropId | "")}>
              <option value="">{t("সব / অন্য", "Any / other")}</option>
              {CROPS.map((c) => (
                <option key={c.id} value={c.id}>
                  {t(c.name)}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        {mode === "file" ? (
          <Field
            htmlFor="src-file"
            label={t("ফাইল", "File")}
            hint={t(
              `PDF (সর্বোচ্চ ${n(KB_PDF_MAX_PAGES)} পাতা), Word (.docx), TXT, MD, CSV, JPG, PNG, WebP। সর্বোচ্চ ৪ MB।`,
              `PDF (up to ${KB_PDF_MAX_PAGES} pages), Word (.docx), TXT, MD, CSV, JPG, PNG, WebP. 4 MB at most.`,
            )}
          >
            <input
              ref={fileRef}
              id="src-file"
              type="file"
              accept={KB_FILE_ACCEPT}
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null;
                setFile(f);
                if (f && !title.trim()) setTitle(f.name.replace(/\.[^.]+$/, "").slice(0, 200));
              }}
              className="block w-full rounded-xl border border-line-2 p-2 text-sm text-ink-2 file:mr-3 file:h-9 file:rounded-lg file:border-0 file:bg-leaf-50 file:px-3 file:font-medium file:text-leaf-800"
            />
          </Field>
        ) : (
          <Field htmlFor="src-text" label={t("লেখা", "Text")}>
            <TextArea id="src-text" rows={7} value={text} maxLength={KB_TEXT_MAX_CHARS} onChange={(e) => setText(e.target.value)} />
          </Field>
        )}
        {error ? <Notice tone="alarm">{error}</Notice> : null}
        <Button type="submit" icon="plus" loading={busy}>
          {t("যোগ করুন", "Add source")}
        </Button>
      </form>
    </Card>
  );
}

/** The text the AI reads, editable: scans and photos are sometimes read wrongly. */
export function EditSource({ source, onClose, onSaved }: { source: KbSourceDetail; onClose: () => void; onSaved: (row: KbSourceRow) => void }) {
  const { t } = useT();
  const errorText = useErrorText();
  const [title, setTitle] = useState(source.title);
  const [text, setText] = useState(source.text);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  const newTitle = title.trim() !== source.title;
  const newText = text !== source.text;

  useEffect(() => {
    ref.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, []);

  const save = async () => {
    setError("");
    setBusy(true);
    try {
      onSaved(await updateKbSource(source.id, { ...(newTitle ? { title: title.trim() } : {}), ...(newText ? { text } : {}) }));
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };

  return (
    <div ref={ref} className="scroll-mt-20">
      <Card
        title={t("এআই যে লেখা পড়ে", "The text the AI reads")}
        className="mb-6"
        action={
          <Button size="sm" variant="ghost" onClick={onClose}>
            {t("বন্ধ করুন", "Close")}
          </Button>
        }
      >
        <div className="space-y-4 px-5 pb-5 pt-3">
          <Field htmlFor="edit-title" label={t("শিরোনাম", "Title")}>
            <TextInput id="edit-title" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <Field htmlFor="edit-text" label={t("লেখা", "Text")} hint={t("ফাইল ভুল পড়া হলে এখানে ঠিক করুন।", "If the file was read wrongly, correct it here.")}>
            <TextArea id="edit-text" rows={14} value={text} maxLength={KB_TEXT_MAX_CHARS} onChange={(e) => setText(e.target.value)} />
          </Field>
          {error ? <Notice tone="alarm">{error}</Notice> : null}
          <div className="flex flex-wrap items-center gap-4">
            <Button onClick={() => void save()} loading={busy} disabled={(!newTitle && !newText) || title.trim().length < 2 || !text.trim()}>
              {t("সংরক্ষণ", "Save")}
            </Button>
            {source.fileName ? (
              <a href={kbSourceFileUrl(source.id)} className="text-sm font-medium text-leaf-700 underline underline-offset-2">
                {t("মূল ফাইল নামান", "Download the original file")}
              </a>
            ) : null}
          </div>
        </div>
      </Card>
    </div>
  );
}
