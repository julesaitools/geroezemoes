/* Verbindt mixer, tafereel, speler en opslag. */
{
  const { GELUIDEN, PRESETS, SFEREN, verras, varieer, beschrijf, schoon, sleutel } = Mixen;
  const $ = (id) => document.getElementById(id);
  const WEER = ['regen', 'wind', 'zee', 'beek', 'bruin', 'roze']; // vervagen mee; voorwerpen zijn er wel of niet
  const wortel = document.documentElement;

  // Opslag kan ontbreken of geweigerd worden; de app werkt dan gewoon zonder.
  const opslag = {
    lees(naam) { try { return JSON.parse(localStorage.getItem('geroezemoes.' + naam)); } catch { return null; } },
    schrijf(naam, waarde) { try { localStorage.setItem('geroezemoes.' + naam, JSON.stringify(waarde)); return true; } catch { return false; } },
  };

  const geldigeStand = (s) => ({
    mix: schoon(s?.mix),
    naam: String(s?.naam ?? '').slice(0, 200) || beschrijf(schoon(s?.mix)),
    sfeer: SFEREN.includes(s?.sfeer) ? s.sfeer : 'ontspannen',
    preset: PRESETS.some((p) => p.id === s?.preset) ? s.preset : null,
    vast: Boolean(s?.vast),
  });
  const uitPreset = (p) => ({ mix: { ...p.mix }, naam: p.naam, sfeer: p.sfeer, preset: p.id, vast: true });

  const bewaard = opslag.lees('stand');
  let stand = bewaard ? geldigeStand(bewaard) : uitPreset(PRESETS[2]);
  let eigen = (Array.isArray(opslag.lees('mixen')) ? opslag.lees('mixen') : []).map(geldigeStand);
  const vorige = [];
  const laatsteVolume = {}; // waar "aan" naar terugkeert

  const speler = new Speler({ bijWijziging: toonStatus });
  const totaal = opslag.lees('totaal');
  if (typeof totaal === 'number') $('totaal').value = totaal;
  speler.zetTotaal($('totaal').value / 100);

  $('levend').checked = opslag.lees('levend') === true;
  speler.zetLevend($('levend').checked);

  // ---- opbouw ----
  $('presets').innerHTML = PRESETS.map((p) => `<button type="button" data-preset="${p.id}">${p.naam}</button>`).join('');
  $('mixer').innerHTML = [...new Set(GELUIDEN.map((g) => g.groep))].map((groep) => `
    <section class="groep"><h2>${groep}</h2><div>${GELUIDEN.filter((g) => g.groep === groep).map((g) => `
      <div class="schuif" data-id="${g.id}"><label for="v-${g.id}">${g.naam}</label><button type="button"></button>
      <input type="range" id="v-${g.id}" min="0" max="100" step="1"></div>`).join('')}</div></section>`).join('');
  $('regen').innerHTML = Array.from({ length: 150 }, (_, i) => {
    // Vijf gelijke banen, elk (-40, 130) verschoven: precies de animatiestap, dus zonder sprong.
    const k = i % 30, baan = Math.floor(i / 30) - 1;
    const x = ((k * 197) % 30) * 45 + (k % 4) * 9 - 40 * baan, y = ((k * 83) % 130) + 130 * baan;
    return `<path d="M${x} ${y}l-8 26"/>`;
  }).join('');

  const rijen = Object.fromEntries([...document.querySelectorAll('.schuif')].map((r) =>
    [r.dataset.id, { rij: r, knop: r.querySelector('button'), schuif: r.querySelector('input'), naam: r.querySelector('label').textContent }]));

  // ---- tonen ----
  function toon() {
    for (const [id, { rij, knop, schuif, naam }] of Object.entries(rijen)) {
      const v = stand.mix[id] || 0;
      if (v) laatsteVolume[id] = v;
      schuif.value = v;
      schuif.style.setProperty('--p', v + '%');
      schuif.setAttribute('aria-valuetext', v ? v + ' procent' : 'uit');
      rij.classList.toggle('aan', v > 0);
      knop.textContent = v ? v + '%' : 'Uit';
      knop.setAttribute('aria-label', v ? `${naam} staat op ${v}%, zet uit` : `${naam} staat uit, zet aan`);
      for (const g of document.querySelectorAll(`[data-s=${id}]`)) g.style.opacity = !v ? 0 : WEER.includes(id) ? 0.4 + 0.6 * Math.min(1, v / 60) : 1;
    }
    wortel.dataset.sfeer = stand.sfeer;
    document.querySelector('meta[name=theme-color]').content = getComputedStyle(wortel).getPropertyValue('--grond').trim();
    for (const k of $('presets').children) k.setAttribute('aria-pressed', k.dataset.preset === stand.preset);
    $('mixtitel').textContent = stand.naam;
    $('terug').disabled = !vorige.length;
    toonTotaal();
    toonStatus();
  }

  function toonTotaal() { $('totaal').style.setProperty('--p', $('totaal').value + '%'); }

  function toonStatus() {
    const { speelt, bezig, mislukt, resterend } = speler;
    document.body.classList.toggle('speelt', speelt);
    $('speel').setAttribute('aria-label', speelt ? 'Pauzeren' : 'Afspelen');
    let tekst = speelt ? 'Speelt' : 'Gepauzeerd';
    if (speelt && !Object.keys(stand.mix).length) tekst = 'Zet een schuif open';
    else if (speelt && bezig.size) tekst = 'Geluid wordt gemaakt…';
    else if (speelt && mislukt.size) tekst = 'Een geluid kon niet worden gemaakt';
    else if (resterend) {
      const m = Math.ceil(resterend / 60);
      tekst += speelt ? `, stopt over ${m} min` : `, nog ${m} min op de timer`;
    }
    if ($('status').textContent !== tekst) $('status').textContent = tekst;
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = speelt ? 'playing' : 'paused';
  }

  function toonEigen() {
    $('eigen').replaceChildren(...eigen.map((m, i) => {
      const li = document.createElement('li'), kies = document.createElement('button'), weg = document.createElement('button');
      kies.type = weg.type = 'button';
      kies.textContent = m.naam;
      kies.onclick = () => zet({ ...m, mix: { ...m.mix } });
      weg.setAttribute('aria-label', `Verwijder ${m.naam}`);
      weg.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
      weg.onclick = () => {
        eigen.splice(i, 1);
        opslag.schrijf('mixen', eigen);
        toonEigen();
        meld(`${m.naam} is verwijderd.`, () => { eigen.splice(i, 0, m); opslag.schrijf('mixen', eigen); toonEigen(); meld(''); });
      };
      li.append(kies, weg);
      return li;
    }));
    $('eigen-leeg').hidden = eigen.length > 0;
  }

  function meld(tekst, herstel) {
    $('melding').textContent = tekst + ' ';
    if (!herstel) return;
    const k = document.createElement('button');
    k.type = 'button';
    k.className = 'herstel';
    k.textContent = 'Zet terug';
    k.onclick = herstel;
    $('melding').append(k);
  }

  // ---- wijzigen ----
  function pasToe(nieuw) {
    stand = nieuw;
    speler.zetMix(stand.mix);
    opslag.schrijf('stand', stand);
    if ('mediaSession' in navigator && window.MediaMetadata)
      navigator.mediaSession.metadata = new MediaMetadata({ title: stand.naam, artist: 'Geroezemoes' });
    toon();
  }

  /** Vervangt de hele mix; de oude blijft bereikbaar met "Vorige mix". */
  function zet(nieuw) {
    if (sleutel(stand.mix)) vorige.push(stand);
    if (vorige.length > 30) vorige.shift();
    pasToe(nieuw);
    if (!speler.speelt) speler.speel();
  }

  function zetVolume(id, v) {
    const mix = { ...stand.mix };
    if (v > 0) mix[id] = v; else delete mix[id];
    // Een preset of eigen mix houdt zijn naam; een verrassing heet naar wat erin zit.
    const naam = stand.vast ? stand.naam.replace(/, aangepast$/, '') + ', aangepast' : beschrijf(mix);
    pasToe({ ...stand, mix, naam });
  }

  // ---- bediening ----
  $('presets').onclick = (e) => {
    const p = PRESETS.find((x) => x.id === e.target.closest('button')?.dataset.preset);
    if (!p) return;
    // Dezelfde preset nog eens: een nieuwe mix in die categorie. Is er sinds het openen
    // nog niets afgespeeld, dan start de eerste klik gewoon de mix die er staat.
    if (p.id !== stand.preset) zet(uitPreset(p));
    else if (!speler.ctx) speler.speel();
    else zet({ ...varieer(p, stand.mix), preset: p.id, vast: true });
  };
  $('verras').onclick = () => zet({ ...verras(stand.mix), preset: null, vast: false });
  $('terug').onclick = () => { if (vorige.length) pasToe(vorige.pop()); };
  $('mixer').oninput = (e) => zetVolume(e.target.closest('.schuif').dataset.id, Number(e.target.value));
  $('mixer').onclick = (e) => {
    const id = e.target.closest('button')?.closest('.schuif').dataset.id;
    if (id) zetVolume(id, stand.mix[id] ? 0 : laatsteVolume[id] || 40);
  };
  $('totaal').oninput = (e) => {
    speler.zetTotaal(e.target.value / 100);
    opslag.schrijf('totaal', Number(e.target.value));
    toonTotaal();
  };
  $('speel').onclick = () => (speler.speelt ? speler.pauzeer() : speler.speel());
  $('levend').onchange = (e) => {
    speler.zetLevend(e.target.checked);
    opslag.schrijf('levend', e.target.checked);
  };
  $('timer').onchange = (e) => { speler.zetTimer(Number(e.target.value)); toonStatus(); };
  $('bewaar').onsubmit = (e) => {
    e.preventDefault();
    const naam = $('mixnaam').value.trim();
    if (!naam) return;
    if (!sleutel(stand.mix)) return meld('Zet eerst minstens één schuif open.');
    const bestaat = eigen.findIndex((m) => m.naam.toLowerCase() === naam.toLowerCase());
    const mix = { mix: { ...stand.mix }, naam, sfeer: stand.sfeer, preset: null, vast: true };
    if (bestaat >= 0) eigen[bestaat] = mix; else eigen.push(mix);
    const gelukt = opslag.schrijf('mixen', eigen);
    $('mixnaam').value = '';
    toonEigen();
    meld(gelukt ? `${naam} is ${bestaat >= 0 ? 'bijgewerkt' : 'bewaard'}.` : `${naam} blijft alleen staan zolang deze pagina open is.`);
  };

  addEventListener('keydown', (e) => {
    if (e.code !== 'Space' || e.target.closest('button, select, input:not([type=range])')) return;
    e.preventDefault();
    $('speel').click();
  });
  if ('mediaSession' in navigator) {
    navigator.mediaSession.setActionHandler('play', () => speler.speel());
    navigator.mediaSession.setActionHandler('pause', () => speler.pauzeer());
    navigator.mediaSession.setActionHandler('nexttrack', () => $('verras').click());
  }
  // Na een telefoontje of vergrendeling kan de browser het geluid hebben stilgezet.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && speler.speelt && speler.ctx.state !== 'running') speler.speel();
  });
  setInterval(() => {
    if (speler.resterend === 0) {
      speler.pauzeer();
      $('timer').value = '0';
      // Pas na het wegsterven de timer opruimen, anders klinkt de mix nog even op.
      setTimeout(() => speler.zetTimer(0), 600);
    }
    if (speler.resterend !== null) toonStatus();
  }, 1000);

  // ---- als app op de telefoon ----
  const alsApp = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  if ('serviceWorker' in navigator && location.protocol.startsWith('http') && window.top === window) {
    navigator.serviceWorker.register('sw.js').catch((fout) => console.warn('Offline gebruik niet beschikbaar', fout));
    const isApple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    if (!alsApp && isApple) $('installeer-apple').hidden = $('installeer').hidden = false;
    let vraag;
    addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      vraag = e;
      $('installeer-knop').hidden = $('installeer').hidden = false;
    });
    $('installeer-knop').onclick = async () => {
      vraag.prompt();
      await vraag.userChoice;
      $('installeer').hidden = true; // een vraag kan maar één keer gesteld worden
    };
    addEventListener('appinstalled', () => { $('installeer').hidden = true; });
  }

  pasToe(stand);
  toonEigen();
}
