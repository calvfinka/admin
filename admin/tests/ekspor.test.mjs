import test from "node:test";
import assert from "node:assert/strict";
import "../js/admin-ekspor.js";
const E = globalThis.AdminEkspor;
test("CSV: kutip, rumus dinetralkan, rahasia dibuang", () => {
  assert.equal(E.csv([{ a: "x,y", b: "=1+1", token: "r", n: -2 }]), '\ufeffa,b,n\r\n"x,y",\'=1+1,-2');
});
test("ambil: tabel dihalaman sampai habis", async () => {
  const data = Array.from({ length: 1500 }, (_, id) => ({ id }));
  const q = { select: () => q, order: () => q, range: async (a, b) => ({ data: data.slice(a, b + 1) }) };
  assert.equal((await E.ambil({ from: () => q }, { tabel: "t" })).rows.length, 1500);
});
test("baris: ringkasan berisi daftar", () => {
  assert.deepEqual(E.baris({ a: [{ x: 1 }], b: 2 }), [{ bagian: "a", x: 1 }, { bagian: "b", nilai: 2 }]);
});
