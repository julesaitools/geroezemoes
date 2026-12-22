/* Web Audio: speelt de berekende lussen af en regelt volumes en slaaptimer. */
class Speler {
  static UITFADE = 45; // seconden waarin de slaaptimer het geluid laat wegsterven

  static DEINING = [47, 83]; // seconden per golf van de levende mix

  constructor({ bijWijziging }) {
    this.bijWijziging = bijWijziging;
    this.mix = {};
    this.totaal = 0.8;
    this.speelt = false;
    this.stemmen = {}; // id -> { gain, bron, stopklok }
    this.buffers = {}; // id -> Promise<AudioBuffer>
    this.bezig = new Set(); // geluiden die nog berekend worden
    this.mislukt = new Set();
    this.levend = false;
    this.einde = null; // tijdstip op de audioklok; die staat stil tijdens pauze
  }

  start() {
    if (this.ctx) return;
    // Laat iPhones dit als mediaspeler behandelen, ook met de stilteknop aan.
    try { navigator.audioSession.type = 'playback'; } catch {}
    this.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'playback' });
    this.volume = this.ctx.createGain();
    this.volume.gain.value = 0;
    this.slaap = this.ctx.createGain();
    const rem = this.ctx.createDynamicsCompressor(); // vangt pieken op bij volle mixen
    rem.threshold.value = -8;
    rem.ratio.value = 12;
    rem.attack.value = 0.005;
    this.maakGezel();
    this.volume.connect(this.slaap).connect(rem).connect(this.ctx.destination);
    this.ctx.onstatechange = () => this.bijWijziging();
  }

  // Telefoons houden een pagina met een spelend media-element eerder wakker achter het
  // vergrendelscherm en tonen er bediening voor. Dit element zelf bevat alleen stilte.
  maakGezel() {
    const n = 8000 * 10, wav = new DataView(new ArrayBuffer(44 + n));
    const tekst = (p, t) => [...t].forEach((l, i) => wav.setUint8(p + i, l.charCodeAt(0)));
    tekst(0, 'RIFF'); wav.setUint32(4, 36 + n, true); tekst(8, 'WAVEfmt ');
    wav.setUint32(16, 16, true); wav.setUint16(20, 1, true); wav.setUint16(22, 1, true);
    wav.setUint32(24, 8000, true); wav.setUint32(28, 8000, true); wav.setUint16(32, 1, true); wav.setUint16(34, 8, true);
    tekst(36, 'data'); wav.setUint32(40, n, true);
    new Uint8Array(wav.buffer, 44).fill(128);
    this.gezel = new Audio(URL.createObjectURL(new Blob([wav], { type: 'audio/wav' })));
    this.gezel.loop = true;
  }

  /**
   * Twee trage golven met een eigen tempo en beginpunt per geluid. Ze lopen op de
   * audioklok, dus ook als de browser timers op de achtergrond afknijpt.
   */
  maakDeining(doel) {
    const diepte = this.ctx.createGain();
    diepte.gain.value = this.levend ? 1 : 0;
    diepte.connect(doel);
    Speler.DEINING.forEach((sec, i) => {
      const golf = this.ctx.createOscillator(), sterkte = this.ctx.createGain();
      const fase = Math.random() * Math.PI * 2;
      golf.setPeriodicWave(this.ctx.createPeriodicWave([0, Math.cos(fase)], [0, Math.sin(fase)], { disableNormalization: true }));
      golf.frequency.value = 1 / (sec * (0.8 + Math.random() * 0.4));
      sterkte.gain.value = i ? 0.25 : 0.35;
      golf.connect(sterkte).connect(diepte);
      golf.start();
    });
    return diepte.gain;
  }

  zetLevend(aan) {
    this.levend = aan;
    for (const { deining } of Object.values(this.stemmen)) this.naar(deining, aan ? 1 : 0, 1);
  }

  // Een blob-worker werkt ook vanaf file://; zonder worker rekent de pagina zelf.
  bereken(id) {
    const zaad = Math.floor(Math.random() * 2 ** 31);
    if (this.worker === undefined) {
      try {
        const code = `const f=(${geluidFabriek})();onmessage=({data:[id,zaad]})=>{const k=f.maak(id,zaad);postMessage([id,k],k.map(x=>x.buffer))}`;
        this.worker = new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
        this.wacht = {};
        this.worker.onmessage = ({ data: [klaar, kanalen] }) => { this.wacht[klaar](kanalen); delete this.wacht[klaar]; };
        this.worker.onerror = () => {
          this.worker = null;
          for (const [open, los] of Object.entries(this.wacht)) los(this.zelf(open, zaad));
          this.wacht = {};
        };
      } catch { this.worker = null; }
    }
    if (!this.worker) return new Promise((los) => setTimeout(() => los(this.zelf(id, zaad)), 30));
    return new Promise((los) => { this.wacht[id] = los; this.worker.postMessage([id, zaad]); });
  }

  zelf(id, zaad) {
    this.fabriek ??= geluidFabriek();
    return this.fabriek.maak(id, zaad);
  }

  buffer(id) {
    return (this.buffers[id] ??= this.bereken(id).then((kanalen) => {
      const b = this.ctx.createBuffer(2, kanalen[0].length, 32000);
      kanalen.forEach((k, c) => b.copyToChannel(k, c));
      return b;
    }));
  }

  naar(param, waarde, tijd) {
    const nu = this.ctx.currentTime;
    param.cancelScheduledValues(nu);
    param.setTargetAtTime(waarde, nu, tijd);
  }

  zetMix(mix) {
    this.mix = { ...mix };
    if (this.speelt) this.werkBij();
  }

  zetTotaal(v) {
    this.totaal = v;
    if (this.speelt) this.naar(this.volume.gain, v * v, 0.05);
  }

  werkBij() {
    for (const id of new Set([...Object.keys(this.stemmen), ...Object.keys(this.mix)])) {
      const v = (this.mix[id] || 0) / 100;
      let stem = this.stemmen[id];
      if (!stem && !v) continue;
      if (!stem) {
        stem = this.stemmen[id] = { gain: this.ctx.createGain() };
        stem.gain.gain.value = 0;
        const golving = this.ctx.createGain(); // staat op 1, de levende mix schommelt daaromheen
        stem.gain.connect(golving).connect(this.volume);
        stem.deining = this.maakDeining(golving.gain);
      }
      this.naar(stem.gain.gain, v * v * 3, 0.12); // kwadratisch: zo klinkt halverwege ook als half
      clearTimeout(stem.stopklok);
      if (v) this.laatKlinken(id, stem);
      else stem.stopklok = setTimeout(() => { stem.bron?.stop(); stem.bron = null; }, 1500);
    }
  }

  async laatKlinken(id, stem) {
    if (stem.bron || this.bezig.has(id)) return;
    this.bezig.add(id);
    this.mislukt.delete(id);
    this.bijWijziging();
    try {
      const buffer = await this.buffer(id);
      if (this.mix[id] && !stem.bron) {
        const bron = this.ctx.createBufferSource();
        bron.buffer = buffer;
        bron.loop = true;
        bron.connect(stem.gain);
        bron.start(0, Math.random() * buffer.duration);
        stem.bron = bron;
      }
    } catch (fout) {
      console.error(`Geluid ${id} mislukt`, fout);
      delete this.buffers[id];
      this.mislukt.add(id);
    }
    this.bezig.delete(id);
    this.bijWijziging();
  }

  async speel() {
    this.start();
    clearTimeout(this.pauzeklok);
    this.speelt = true;
    this.bijWijziging();
    this.gezel.play().catch(() => {}); // het geluid werkt ook zonder
    this.werkBij();
    this.naar(this.volume.gain, this.totaal ** 2, 0.25);
    try { await this.ctx.resume(); } catch { this.speelt = false; }
    this.bijWijziging();
  }

  pauzeer() {
    if (!this.speelt) return;
    this.speelt = false;
    this.gezel.pause();
    this.naar(this.volume.gain, 0, 0.08);
    this.pauzeklok = setTimeout(() => this.ctx.suspend(), 450);
    this.bijWijziging();
  }

  /** Alleen speeltijd telt mee; 0 zet de timer uit. */
  zetTimer(minuten) {
    this.start();
    if (!this.speelt) this.ctx.suspend();
    const g = this.slaap.gain, nu = this.ctx.currentTime;
    g.cancelScheduledValues(nu);
    g.setValueAtTime(1, nu);
    this.einde = minuten ? nu + minuten * 60 : null;
    if (this.einde) {
      // Vooraf ingepland, dus ook goed als de browser een tabblad op de achtergrond afknijpt.
      g.setValueAtTime(1, this.einde - Speler.UITFADE);
      g.linearRampToValueAtTime(0, this.einde);
    }
  }

  get resterend() {
    return this.einde === null ? null : Math.max(0, this.einde - this.ctx.currentTime);
  }
}
