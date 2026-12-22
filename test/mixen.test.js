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

for (const preset of Mixen.PRESETS) {
  test(`${preset.id}: opnieuw klikken geeft telkens een andere mix uit dezelfde categorie`, () => {
    let vorige = preset.mix;
    const gezien = new Set(), { basis, accent, volumeBasis, volumeAccent } = preset.keuze;
    for (const id of [...basis, ...accent]) assert.ok(Mixen.GELUIDEN.some((g) => g.id === id), id);
    for (let i = 0; i < 1000; i++) {
      const { mix, sfeer, naam } = Mixen.varieer(preset, vorige);
      assert.notEqual(Mixen.sleutel(mix), Mixen.sleutel(vorige));
      assert.ok(Object.keys(mix).length >= 2);
      assert.equal(sfeer, preset.sfeer);
      assert.ok(naam.startsWith(preset.naam + ': '));
      for (const [id, v] of Object.entries(mix)) {
        const [van, tot] = basis.includes(id) ? volumeBasis : volumeAccent;
        assert.ok(basis.includes(id) || accent.includes(id), id);
        assert.ok(v >= van && v <= tot, `${id} op ${v}`);
      }
      for (const [a, b] of Mixen.BOTST) assert.ok(!(mix[a] && mix[b]), `${a} met ${b}`);
      gezien.add(Mixen.sleutel(mix));
      vorige = mix;
    }
    assert.ok(gezien.size >= 25, `slechts ${gezien.size} combinaties`);
  });
}

test('beschrijving en opschonen van opgeslagen gegevens', () => {
  assert.equal(Mixen.beschrijf({ zee: 60, kat: 30, vuur: 45 }), 'Zee, haardvuur en spinnende kat');
  assert.equal(Mixen.beschrijf({}), 'Stilte');
  assert.deepEqual(Mixen.schoon({ zee: 400, kat: 'x', wind: -3, onzin: 50, regen: '20' }), { zee: 100, regen: 20 });
  assert.deepEqual(Mixen.schoon(null), {});
});
