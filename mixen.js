/* Welke geluiden er zijn, de presets en de verrassingsmix. Geen DOM, geen audio. */
const Mixen = (() => {
  // rol: "basis" draagt een mix, "accent" geeft er leven aan.
  const GELUIDEN = [
    { id: 'regen', naam: 'Regen', groep: 'Buiten', rol: 'basis' },
    { id: 'onweer', naam: 'Onweer', groep: 'Buiten', rol: 'accent' },
    { id: 'wind', naam: 'Wind', groep: 'Buiten', rol: 'basis' },
    { id: 'zee', naam: 'Zee', groep: 'Buiten', rol: 'basis' },
    { id: 'beek', naam: 'Beekje', groep: 'Buiten', rol: 'basis' },
    { id: 'vogels', naam: 'Vogels', groep: 'Buiten', rol: 'accent' },
    { id: 'krekels', naam: 'Krekels', groep: 'Buiten', rol: 'accent' },
    { id: 'geroezemoes', naam: 'Geroezemoes', groep: 'Binnen', rol: 'accent' },
    { id: 'vuur', naam: 'Haardvuur', groep: 'Binnen', rol: 'accent' },
    { id: 'toetsen', naam: 'Toetsenbord', groep: 'Binnen', rol: 'accent' },
    { id: 'kat', naam: 'Spinnende kat', groep: 'Binnen', rol: 'accent' },
    { id: 'ventilator', naam: 'Ventilator', groep: 'Binnen', rol: 'basis' },
    { id: 'trein', naam: 'Trein', groep: 'Klankbed', rol: 'basis' },
    { id: 'bruin', naam: 'Bruine ruis', groep: 'Klankbed', rol: 'basis' },
    { id: 'roze', naam: 'Roze ruis', groep: 'Klankbed', rol: 'basis' },
    { id: 'schaal', naam: 'Klankschaal', groep: 'Klankbed', rol: 'accent' },
  ];

  const PRESETS = [
    { id: 'focus', naam: 'Focus', sfeer: 'focus', mix: { bruin: 50, regen: 45, beek: 20 } },
    { id: 'productief', naam: 'Productiviteit', sfeer: 'productief', mix: { geroezemoes: 60, toetsen: 40, ventilator: 25, vogels: 20 } },
    { id: 'ontspannen', naam: 'Ontspanning', sfeer: 'ontspannen', mix: { zee: 60, vuur: 45, schaal: 35, kat: 30 } },
    { id: 'slapen', naam: 'Slapen', sfeer: 'slapen', mix: { regen: 35, bruin: 40, wind: 25, krekels: 15 } },
  ];

  const SFEREN = PRESETS.map((p) => p.sfeer);

  // Combinaties die elkaar in de weg zitten of samen onlogisch klinken.
  const BOTST = [['bruin', 'roze'], ['ventilator', 'roze'], ['onweer', 'vogels'], ['vogels', 'krekels'], ['toetsen', 'schaal']];

  const past = (id, gekozen) => !BOTST.some(([a, b]) => (a === id && gekozen.includes(b)) || (b === id && gekozen.includes(a)));

  const sleutel = (mix) => Object.keys(mix).filter((id) => mix[id] > 0).sort().join('+');

  /** Kiest 1 à 2 dragende geluiden en 1 à 3 accenten; nooit dezelfde combinatie als `vorige`. */
  function verras(vorige = {}, rnd = Math.random) {
    const tussen = (a, b) => Math.round((a + rnd() * (b - a)) / 5) * 5;
    for (;;) {
      const gekozen = [], mix = {};
      const trek = (rol, aantal, van, tot) => {
        const over = GELUIDEN.filter((g) => g.rol === rol).map((g) => g.id);
        while (aantal > 0 && over.length) {
          const [id] = over.splice(Math.floor(rnd() * over.length), 1);
          if (!past(id, gekozen)) continue;
          gekozen.push(id);
          mix[id] = tussen(van, tot);
          aantal--;
        }
      };
      trek('basis', rnd() < 0.55 ? 1 : 2, 35, 65);
      trek('accent', 1 + Math.floor(rnd() * 3), 20, 55);
      if (sleutel(mix) !== sleutel(vorige)) {
        return { mix, sfeer: SFEREN[Math.floor(rnd() * SFEREN.length)], naam: beschrijf(mix) };
      }
    }
  }

  /** "Zee, haardvuur en spinnende kat", luidste geluid voorop. */
  function beschrijf(mix) {
    const namen = GELUIDEN.filter((g) => mix[g.id] > 0)
      .sort((a, b) => mix[b.id] - mix[a.id])
      .map((g) => g.naam.toLowerCase());
    if (!namen.length) return 'Stilte';
    const zin = namen.length > 1 ? namen.slice(0, -1).join(', ') + ' en ' + namen.at(-1) : namen[0];
    return zin[0].toUpperCase() + zin.slice(1);
  }

  /** Maakt van onbekende invoer (opslag) een geldige mix. */
  function schoon(ruw) {
    const mix = {};
    for (const { id } of GELUIDEN) {
      const v = Math.round(Number(ruw?.[id]));
      if (v > 0) mix[id] = Math.min(100, v);
    }
    return mix;
  }

  return { GELUIDEN, PRESETS, SFEREN, BOTST, verras, beschrijf, schoon, sleutel };
})();

if (typeof module !== 'undefined') module.exports = Mixen;
