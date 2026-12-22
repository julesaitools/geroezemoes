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

  // `mix` klinkt bij de eerste klik; nog eens klikken stelt een mix samen uit `keuze`.
  const PRESETS = [
    { id: 'focus', naam: 'Focus', sfeer: 'focus', mix: { bruin: 50, regen: 45, beek: 20 },
      keuze: { basis: ['bruin', 'roze', 'regen', 'beek', 'wind', 'ventilator', 'trein'], accent: ['vuur', 'vogels', 'schaal', 'toetsen'], aantalAccent: [0, 1], volumeBasis: [35, 60], volumeAccent: [15, 30] } },
    { id: 'productief', naam: 'Productiviteit', sfeer: 'productief', mix: { geroezemoes: 60, toetsen: 40, ventilator: 25, vogels: 20 },
      keuze: { basis: ['ventilator', 'trein', 'regen', 'beek', 'roze'], accent: ['geroezemoes', 'toetsen', 'vogels', 'vuur'], aantalAccent: [1, 3], volumeBasis: [25, 45], volumeAccent: [30, 60] } },
    { id: 'ontspannen', naam: 'Ontspanning', sfeer: 'ontspannen', mix: { zee: 60, vuur: 45, schaal: 35, kat: 30 },
      keuze: { basis: ['zee', 'beek', 'regen', 'wind'], accent: ['vuur', 'schaal', 'kat', 'vogels', 'krekels'], aantalAccent: [1, 3], volumeBasis: [35, 60], volumeAccent: [25, 45] } },
    { id: 'slapen', naam: 'Slapen', sfeer: 'slapen', mix: { regen: 35, bruin: 40, wind: 25, krekels: 15 },
      keuze: { basis: ['regen', 'bruin', 'wind', 'zee', 'roze', 'ventilator'], accent: ['krekels', 'kat', 'schaal', 'vuur', 'onweer'], aantalAccent: [0, 1], volumeBasis: [25, 45], volumeAccent: [10, 20] } },
  ];

  const SFEREN = PRESETS.map((p) => p.sfeer);

  // Combinaties die elkaar in de weg zitten of samen onlogisch klinken.
  const BOTST = [['bruin', 'roze'], ['ventilator', 'roze'], ['onweer', 'vogels'], ['vogels', 'krekels'], ['toetsen', 'schaal']];

  const past = (id, gekozen) => !BOTST.some(([a, b]) => (a === id && gekozen.includes(b)) || (b === id && gekozen.includes(a)));

  const sleutel = (mix) => Object.keys(mix).filter((id) => mix[id] > 0).sort().join('+');

  /**
   * Stelt een mix samen uit 1 à 2 dragende geluiden en een aantal accenten.
   * De combinatie verschilt altijd van `vorige`.
   */
  function stelSamen({ basis, accent, aantalAccent: [min, max], volumeBasis, volumeAccent }, vorige, rnd) {
    const tussen = ([a, b]) => Math.round((a + rnd() * (b - a)) / 5) * 5;
    for (;;) {
      const gekozen = [], mix = {};
      const trek = (uit, aantal, volume) => {
        const over = [...uit];
        while (aantal > 0 && over.length) {
          const [id] = over.splice(Math.floor(rnd() * over.length), 1);
          if (!past(id, gekozen)) continue;
          gekozen.push(id);
          mix[id] = tussen(volume);
          aantal--;
        }
      };
      const accenten = min + Math.floor(rnd() * (max - min + 1));
      trek(basis, accenten && rnd() < 0.55 ? 1 : 2, volumeBasis); // altijd minstens twee geluiden
      trek(accent, accenten, volumeAccent);
      if (sleutel(mix) !== sleutel(vorige)) return mix;
    }
  }

  const metRol = (rol) => GELUIDEN.filter((g) => g.rol === rol).map((g) => g.id);

  /** Een willekeurige mix uit alle geluiden. */
  function verras(vorige = {}, rnd = Math.random) {
    const mix = stelSamen({ basis: metRol('basis'), accent: metRol('accent'), aantalAccent: [1, 3], volumeBasis: [35, 65], volumeAccent: [20, 55] }, vorige, rnd);
    return { mix, sfeer: SFEREN[Math.floor(rnd() * SFEREN.length)], naam: beschrijf(mix) };
  }

  /** Een nieuwe mix binnen de categorie van een preset. */
  function varieer(preset, vorige = {}, rnd = Math.random) {
    const mix = stelSamen(preset.keuze, vorige, rnd);
    const wat = beschrijf(mix);
    return { mix, sfeer: preset.sfeer, naam: `${preset.naam}: ${wat[0].toLowerCase()}${wat.slice(1)}` };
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

  return { GELUIDEN, PRESETS, SFEREN, BOTST, verras, varieer, beschrijf, schoon, sleutel };
})();

if (typeof module !== 'undefined') module.exports = Mixen;
