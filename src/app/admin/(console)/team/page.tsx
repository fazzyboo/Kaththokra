"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { LoadFailed, Loading, useErrorText, useLoad } from "@/components/admin/Load";
import { AdminHeader, Card, Table, Td, Th } from "@/components/admin/Shell";
import { Button } from "@/components/ui/Button";
import { Badge, Notice } from "@/components/ui/Display";
import { Field, Select, TextInput } from "@/components/ui/Form";
import { Icon } from "@/components/ui/Icon";
import type { AdminRole, TeamAdded } from "@/lib/admin-types";
import { addTeamMember, getTeam } from "@/lib/api";
import { useT } from "@/lib/i18n";

const ROLES = [
  { id: "admin", bn: "অ্যাডমিন", en: "Admin", can: { bn: "সব কিছু, ফেরত অনুমোদন, সেটিংস", en: "Everything, refunds, settings" } },
  { id: "agronomist", bn: "কৃষিবিদ", en: "Agronomist", can: { bn: "জ্ঞানভান্ডার অনুমোদন, রিভিউ সারি", en: "Approve the knowledge base, review queue" } },
  { id: "analyst", bn: "বিশ্লেষক", en: "Analyst", can: { bn: "ড্যাশবোর্ড, মানচিত্র, CSV (শুধু দেখা)", en: "Dashboard, map, CSV (read only)" } },
  { id: "dealer_manager", bn: "ডিলার ব্যবস্থাপক", en: "Dealer manager", can: { bn: "ডিলার, কমিশন, প্রতারণা সতর্কতা", en: "Dealers, commission, fraud flags" } },
] as const;

/** Roles: admin, agronomist, analyst, dealer-manager (SRS ADM-6). Staff use email + password + TOTP. */
export default function TeamPage() {
  const { t, date } = useT();
  const errText = useErrorText();
  const res = useLoad(() => getTeam(), []);
  const [adding, setAdding] = useState(false);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<AdminRole>("agronomist");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Shown once: the server never returns the otpauth URL or temp password again. */
  const [added, setAdded] = useState<TeamAdded | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.includes("@") || !name.trim()) return setError(t("নাম ও ইমেইল দিন।", "Enter a name and email."));
    setBusy(true);
    setError(null);
    try {
      const r = await addTeamMember({ email: email.trim(), name: name.trim(), role });
      setAdded(r);
      setAdding(false);
      setEmail("");
      setName("");
      void res.reload();
    } catch (err) {
      setError(errText(err));
    } finally {
      setBusy(false);
    }
  };

  const copy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      window.setTimeout(() => setCopied(null), 2000);
    } catch {
      /* clipboard blocked: the text is selectable */
    }
  };

  return (
    <div>
      <AdminHeader
        title={t("টিম ও ভূমিকা", "Team and roles")}
        description={t("প্রতিটি সুবিধাপ্রাপ্ত কাজ অডিট লগে রেকর্ড হয়।", "Every privileged action is recorded in the audit log.")}
        actions={
          <Button size="sm" icon="plus" variant={adding ? "secondary" : "primary"} onClick={() => setAdding((a) => !a)}>
            {t("সদস্য আমন্ত্রণ", "Invite member")}
          </Button>
        }
      />
      {added ? (
        <Notice tone="leaf" className="mb-6" title={t(`${added.name} যোগ হয়েছে`, `${added.name} was added`)}>
          <p>{t("এগুলো শুধু এখন একবার দেখানো হচ্ছে। নিরাপদে সদস্যকে দিন।", "These are shown only once, now. Hand them to the member securely.")}</p>
          <div className="mt-3 space-y-2">
            <div>
              <p className="text-xs">{t("অথেনটিকেটর অ্যাপে যোগ করার লিংক (otpauth)", "Authenticator setup link (otpauth)")}</p>
              <div className="mt-1 flex items-start gap-2">
                <code className="min-w-0 flex-1 break-all rounded-lg bg-paper px-3 py-2 font-mono text-xs text-ink">{added.otpauthUrl}</code>
                <Button size="sm" variant="secondary" icon={copied === "otp" ? "check" : undefined} onClick={() => copy("otp", added.otpauthUrl)}>
                  {copied === "otp" ? t("কপি হয়েছে", "Copied") : t("কপি", "Copy")}
                </Button>
              </div>
            </div>
            {added.tempPassword ? (
              <div>
                <p className="text-xs">{t("অস্থায়ী পাসওয়ার্ড", "Temporary password")}</p>
                <div className="mt-1 flex items-start gap-2">
                  <code className="min-w-0 flex-1 break-all rounded-lg bg-paper px-3 py-2 font-mono text-xs text-ink">{added.tempPassword}</code>
                  <Button size="sm" variant="secondary" icon={copied === "pw" ? "check" : undefined} onClick={() => copy("pw", added.tempPassword!)}>
                    {copied === "pw" ? t("কপি হয়েছে", "Copied") : t("কপি", "Copy")}
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
          <Button size="sm" variant="ghost" className="mt-3" onClick={() => setAdded(null)}>
            {t("সংরক্ষণ করেছি, লুকান", "I've saved them, hide")}
          </Button>
        </Notice>
      ) : null}

      {adding ? (
        <Card title={t("নতুন সদস্য", "New member")} className="mb-6">
          <form onSubmit={add} className="grid gap-4 px-5 pb-5 pt-3 md:grid-cols-[1fr_1fr_12rem_auto] md:items-end">
            <Field label={t("নাম", "Name")} htmlFor="tm-name">
              <TextInput id="tm-name" size="sm" value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label={t("ইমেইল", "Email")} htmlFor="tm-email">
              <TextInput id="tm-email" size="sm" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <Field label={t("ভূমিকা", "Role")} htmlFor="tm-role">
              <Select id="tm-role" size="sm" value={role} onChange={(e) => setRole(e.target.value as AdminRole)}>
                {ROLES.map((r) => (
                  <option key={r.id} value={r.id}>
                    {t(r.bn, r.en)}
                  </option>
                ))}
              </Select>
            </Field>
            <Button type="submit" size="sm" icon="plus" loading={busy}>
              {t("যোগ করুন", "Add")}
            </Button>
            {error ? <Notice tone="alarm" className="md:col-span-4">{error}</Notice> : null}
            <p className="text-xs text-ink-3 md:col-span-4">
              {t("সার্ভার একটি অস্থায়ী পাসওয়ার্ড ও TOTP গোপন কোড তৈরি করবে।", "The server creates a temporary password and a TOTP secret.")}
            </p>
          </form>
        </Card>
      ) : null}

      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {ROLES.map((r) => (
          <div key={r.id} className="rounded-2xl border border-line bg-paper px-4 py-4">
            <p className="font-semibold">{t(r.bn, r.en)}</p>
            <p className="mt-1 text-sm text-ink-2">{t(r.can)}</p>
          </div>
        ))}
      </div>
      {res.error ? (
        <LoadFailed error={res.error} onRetry={() => void res.reload()} />
      ) : res.loading ? (
        <Loading rows={3} />
      ) : (
      <Card>
        <Table>
          <thead>
            <tr>
              <Th>{t("নাম", "Name")}</Th>
              <Th>{t("ভূমিকা", "Role")}</Th>
              <Th>TOTP</Th>
              <Th>{t("শেষ সক্রিয়", "Last active")}</Th>
            </tr>
          </thead>
          <tbody>
            {(res.data ?? []).map((m) => {
              const role = ROLES.find((r) => r.id === m.role) ?? { bn: m.role, en: m.role };
              return (
                <tr key={m.email}>
                  <Td>
                    <span className="block font-medium">{m.name}</span>
                    <span className="text-xs text-ink-3">{m.email}</span>
                  </Td>
                  <Td>{t(role.bn, role.en)}</Td>
                  <Td>
                    {m.totp ? (
                      <Badge tone="leaf" icon="check">
                        {t("চালু", "On")}
                      </Badge>
                    ) : (
                      <Badge tone="alarm" icon="alert">
                        {t("বন্ধ", "Off")}
                      </Badge>
                    )}
                  </Td>
                  <Td className="text-ink-2">{m.last ? date(m.last, true) : t("কখনো না", "Never")}</Td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      </Card>
      )}
      <p className="mt-3 flex items-center gap-1.5 text-xs text-ink-3">
        <Icon name="shield" size={14} />
        {t("TOTP ছাড়া কেউ সাইন ইন করতে পারবে না।", "Nobody can sign in without TOTP.")}
      </p>
    </div>
  );
}
