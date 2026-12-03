import test from "node:test";
import assert from "node:assert/strict";
await import("../js/draf-artis.js");
const { tahapAntrean } = globalThis.DrafArtis;
const q = { artist_id: "a", status: "queued", created_at: "2026-12-01T13:00:00Z" };
const ikon = (x) => x.map((t) => t.ikon).join("");

test("centang mengikuti keadaan nyata", () => {
  assert.equal(ikon(tahapAntrean(q, [])), "✓○○");
  assert.equal(ikon(tahapAntrean({ ...q, status: "failed", started_at: q.created_at, pesan: "x" }, [])), "✓✓✕");
  const done = { ...q, status: "done", started_at: "2026-12-01T13:10:00Z", finished_at: "2026-12-01T13:11:00Z" };
  const t = tahapAntrean(done, [{ artist_id: "a", status: "approved", created_at: "2026-12-01T13:10:30Z" }, { artist_id: "a", status: "pending", created_at: "2026-12-01T13:10:31Z" }, { artist_id: "b", status: "approved", created_at: "2026-12-01T13:10:30Z" }]);
  assert.equal(ikon(t), "✓✓✓✓");
  assert.match(t[3].teks, /1 tayang, 1 menunggu/);
  assert.equal(ikon(tahapAntrean(done, [])), "✓✓✓○");
  assert.equal(ikon(tahapAntrean(done, null)), "✓✓✓○");
});
