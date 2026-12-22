const test = require('node:test');
const assert = require('node:assert/strict');
const Mixen = require('../mixen.js');

test('presets gebruiken alleen bestaande geluiden en geldige volumes', () => {
  assert.equal(Mixen.PRESETS.length, 4);
  for (const p of Mixen.PRESETS) assert.deepEqual(Mixen.schoon(p.mix), p.mix);
});

test('verrassingsmix is gevarieerd, zonder botsingen en nooit gelijk aan de vorige', () => {
  let vorige = {};
  const gezien = new Set();
  for (let i = 0; i < 2000; i++) {
    const { mix, naam } = Mixen.verras(vorige);
    const ids = Object.keys(mix);
    assert.ok(ids.length >= 2 && ids.length <= 5);
    assert.ok(ids.some((id) => Mixen.GELUIDEN.find((g) => g.id === id).rol === 'basis'));
    for (const [a, b] of Mixen.BOTST) assert.ok(!(mix[a] && mix[b]), `${a} met ${b}`);
    for (const v of Object.values(mix)) assert.ok(v >= 20 && v <= 65);
    assert.notEqual(Mixen.sleutel(mix), Mixen.sleutel(vorige));
    assert.ok(naam.length > 3);
    gezien.add(Mixen.sleutel(mix));
    vorige = mix;
  }
  assert.ok(gezien.size > 200);
});

test('beschrijving en opschonen van opgeslagen gegevens', () => {
  assert.equal(Mixen.beschrijf({ zee: 60, kat: 30, vuur: 45 }), 'Zee, haardvuur en spinnende kat');
  assert.equal(Mixen.beschrijf({}), 'Stilte');
  assert.deepEqual(Mixen.schoon({ zee: 400, kat: 'x', wind: -3, onzin: 50, regen: '20' }), { zee: 100, regen: 20 });
  assert.deepEqual(Mixen.schoon(null), {});
});
