import assert from "node:assert/strict";
import { test } from "node:test";
import { chunkText, dot, extractCitations, normalize, stripDoses } from "@/server/rag/text";

test("chunks stay near the target size, lose nothing and overlap", () => {
  const paras = Array.from({ length: 30 }, (_, i) => `Paragraph ${i} ${"word ".repeat(40)}end${i}.`);
  const chunks = chunkText(paras.join("\n\n"));
  assert.ok(chunks.length > 3);
  for (const c of chunks) assert.ok(c.length <= 1400, String(c.length));
  for (let i = 0; i < 30; i++) assert.ok(chunks.some((c) => c.includes(`end${i}.`)), `end${i}`);
});

test("one long Bangla paragraph is split at the danda", () => {
  const chunks = chunkText("ধানের ব্লাস্ট একটি ছত্রাকজনিত রোগ। ".repeat(120));
  assert.ok(chunks.length > 2);
  for (const c of chunks) assert.ok(c.endsWith("।"), c.slice(-20));
});

test("empty text gives no chunks", () => assert.deepEqual(chunkText(" \n\n "), []));

test("similarity of normalized vectors", () => {
  assert.ok(Math.abs(dot(normalize([3, 4]), normalize([6, 8])) - 1) < 1e-6);
  assert.equal(dot(normalize([1, 0]), normalize([0, 1])), 0);
});

test("citation markers are removed and collected, Bangla digits too", () => {
  assert.deepEqual(extractCitations("Drain the field [K2]. Use clean seed [K1, K2]।"), { text: "Drain the field. Use clean seed।", cited: [2, 1] });
  assert.deepEqual(extractCitations("পানি সরান [K৩]।"), { text: "পানি সরান।", cited: [3] });
  assert.deepEqual(extractCitations("See [1] and [note]."), { text: "See [1] and [note].", cited: [] });
});

test("sentences with a pesticide dose are removed, the rest stays", () => {
  const en = stripDoses("Remove sick leaves. Spray tricyclazole 0.6 g per litre of water. Keep the field clean.");
  assert.deepEqual(en, { text: "Remove sick leaves. Keep the field clean.", removed: true });
  const bn = stripDoses("আক্রান্ত পাতা তুলে ফেলুন। প্রতি লিটার পানিতে ২ গ্রাম ম্যানকোজেব মিশিয়ে দিন। জমি পরিষ্কার রাখুন।");
  assert.deepEqual(bn, { text: "আক্রান্ত পাতা তুলে ফেলুন। জমি পরিষ্কার রাখুন।", removed: true });
  for (const dose of ["2 g/L", "Use 400 ml/ha", "2.5 gm per liter", "লিটারে ১.৫ মিলি", "বিঘায় ৮০ গ্রাম"]) assert.ok(stripDoses(dose).removed, dose);
});

test("ordinary numbers are not taken for doses", () => {
  for (const ok of ["Keep 5 cm of water in the field.", "Plant rows 20 cm apart on 2 hectares.", "Night temperature of 20 °C favours blast.", "প্রতি বিঘায় ৩টি গাছ দেখুন।", "It spreads in 3 days."])
    assert.deepEqual(stripDoses(ok), { text: ok, removed: false });
});
