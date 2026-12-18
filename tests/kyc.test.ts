import assert from "node:assert/strict";
import { test } from "node:test";

process.env.MONGODB_URI ||= "mongodb://localhost:27017";
process.env.KYC_KEY = Buffer.alloc(32, 7).toString("base64url");

import { canonicalNid, cleanNid, isNidFormat, isValidDob, nidMatchesDob } from "@/lib/nid";
import { decryptKyc, encryptKyc, hashNid } from "@/server/lib/kyc-crypto";

test("NID format: 10, 13 or 17 digits, Bangla digits accepted", () => {
  assert.equal(cleanNid("১২৩ ৪৫৬-৭৮৯০"), "1234567890");
  for (const ok of ["1234567890", "1234567890123", "19801234567890123"]) assert.ok(isNidFormat(ok), ok);
  for (const bad of ["", "123456789", "12345678901", "1111111111", "12345abcde"]) assert.ok(!isNidFormat(bad), bad);
});

test("17-digit NID must start with the birth year; 13 and 17 are the same card", () => {
  assert.ok(nidMatchesDob("19801234567890123", "1980-05-01"));
  assert.ok(!nidMatchesDob("19801234567890123", "1981-05-01"));
  assert.equal(canonicalNid("1234567890123", "1980-05-01"), canonicalNid("19801234567890123", "1980-05-01"));
});

test("birth date: real date, 16 or over", () => {
  const now = new Date("2026-12-13T00:00:00Z");
  assert.ok(isValidDob("2010-12-13", now));
  for (const bad of ["2010-12-14", "1990-02-30", "1800-01-01", "13-12-1990", ""]) assert.ok(!isValidDob(bad, now), bad);
});

test("ciphertext round-trips, differs each time, and is bound to the user", () => {
  const a = encryptKyc("1234567890", "u-1");
  assert.equal(decryptKyc(a, "u-1"), "1234567890");
  assert.notEqual(a, encryptKyc("1234567890", "u-1"));
  assert.ok(!a.includes("1234567890"));
  assert.throws(() => decryptKyc(a, "u-2"));
  assert.equal(hashNid("1234567890"), hashNid("1234567890"));
});
