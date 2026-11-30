import test from "node:test";
import assert from "node:assert/strict";
import { susun } from "../tools/riwayat.mjs";
test("commit teknis disaring", () => {
  const r = susun("2026-11-30T10:00:00+07:00\tPanel unduh CSV\n2026-11-30T09:00:00+07:00\tCatat riwayat pembaruan\n2026-11-30T08:00:00+07:00\tAdd files via upload");
  assert.deepEqual(r.map((x) => x.judul), ["Panel unduh CSV"]);
});
