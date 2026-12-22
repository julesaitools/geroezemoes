const test = require('node:test');
const assert = require('node:assert/strict');
const { geluidFabriek } = require('../geluiden.js');
const Mixen = require('../mixen.js');

const fabriek = geluidFabriek();

test('elk geluid in de mixer heeft een recept en andersom', () => {
  assert.deepEqual(Mixen.GELUIDEN.map((g) => g.id).sort(), [...fabriek.ids].sort());
});

for (const id of fabriek.ids) {
  test(`${id}: hoorbaar, onvervormd en naadloos`, () => {
    for (const kanaal of fabriek.maak(id, 7)) {
      const n = kanaal.length;
      let piek = 0, som = 0, sprong = 0, geldig = true;
      for (let i = 0; i < n; i++) {
        if (!Number.isFinite(kanaal[i])) geldig = false;
        piek = Math.max(piek, Math.abs(kanaal[i]));
        som += kanaal[i] ** 2;
        if (i) sprong = Math.max(sprong, Math.abs(kanaal[i] - kanaal[i - 1]));
      }
      assert.ok(geldig, 'bevat ongeldige waarden');
      const rms = Math.sqrt(som / n), doel = fabriek.luidheid(id);
      assert.ok(piek <= 0.96, `piek ${piek}`);
      assert.ok(rms > doel * 0.5 && rms < doel * 1.5, `rms ${rms}, doel ${doel}`);
      assert.ok(Math.abs(kanaal[0] - kanaal[n - 1]) <= sprong, 'tik op de lusrand');
    }
  });
}

