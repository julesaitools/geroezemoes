/*
 * Klanksynthese: elk geluid wordt berekend, er zijn geen opnames nodig.
 *
 * Alles staat in één functie zonder verwijzingen naar buiten, zodat app.js de
 * broncode als Web Worker kan starten (ook als de pagina via file:// opent).
 *
 * Elk geluid is een naadloze stereolus, opgebouwd uit twee delen:
 *  - een "bed" van doorlopende ruis, waarvan het einde in het begin overvloeit;
 *  - losse gebeurtenissen (druppels, kwinkslagen) die over de lusrand doorlopen.
 */
function geluidFabriek() {
  const SR = 32000;
  const TAU = Math.PI * 2;
  let rnd = Math.random;

  function zaai(zaad) {
    let a = zaad >>> 0;
    rnd = () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const tussen = (a, b) => a + rnd() * (b - a);
  const kies = (lijst) => lijst[Math.floor(rnd() * lijst.length)];

  // ---- bouwstenen ----
  const wit = (n) => Float32Array.from({ length: n }, () => rnd() * 2 - 1);

  function roze(n) {
    const uit = new Float32Array(n);
    let a = 0, b = 0, c = 0;
    for (let i = 0; i < n; i++) {
      const w = rnd() * 2 - 1;
      a = 0.99765 * a + w * 0.099046;
      b = 0.963 * b + w * 0.2965164;
      c = 0.57 * c + w * 1.0526913;
      uit[i] = (a + b + c + w * 0.1848) * 0.2;
    }
    return uit;
  }

  function bruin(n) {
    const uit = new Float32Array(n);
    let y = 0;
    for (let i = 0; i < n; i++) {
      y = (y + 0.02 * (rnd() * 2 - 1)) / 1.004;
      uit[i] = y * 5;
    }
    return uit;
  }

  // Vloeiend zwervende waarde van 0 tot 1, met ongeveer `sec` tussen de knikken.
  function zwerf(n, sec) {
    const stap = sec * SR;
    const punten = Array.from({ length: Math.ceil(n / stap) + 2 }, () => rnd());
    return (i) => {
      const p = i / stap, k = Math.floor(p), f = p - k;
      return punten[k] + (punten[k + 1] - punten[k]) * f * f * (3 - 2 * f);
    };
  }

  // Filter waarvan de frequentie een getal of een functie van de tijd mag zijn.
  function filter(x, soort, freq, q = 0.707) {
    const uit = new Float32Array(x.length);
    const vast = typeof freq === 'number';
    let s1 = 0, s2 = 0, g = 0, a1 = 0;
    const k = 1 / q;
    for (let i = 0; i < x.length; i++) {
      if (i === 0 || (!vast && i % 32 === 0)) {
        g = Math.tan((Math.PI * Math.min(vast ? freq : freq(i), SR * 0.45)) / SR);
        a1 = 1 / (1 + g * (g + k));
      }
      const v3 = x[i] - s2;
      const v1 = a1 * (s1 + g * v3);
      const v2 = s2 + g * v1;
      s1 = 2 * v1 - s1;
      s2 = 2 * v2 - s2;
      uit[i] = soort === 'laag' ? v2 : soort === 'band' ? v1 * k : x[i] - k * v1 - v2;
    }
    return uit;
  }

  const FADE = SR * 2;
  // Maakt een bed iets te lang en laat de staart overvloeien in het begin.
  function bed(n, maak) {
    const x = maak(n + FADE);
    const uit = x.slice(0, n);
    for (let i = 0; i < FADE; i++) {
      const h = ((i / FADE) * Math.PI) / 2;
      uit[i] = x[i] * Math.sin(h) + x[n + i] * Math.cos(h);
    }
    return uit;
  }

  const stereo = (n) => [new Float32Array(n), new Float32Array(n)];
  const stereoBed = (n, maak) => [bed(n, maak), bed(n, maak)];

  // Plaatst een gebeurtenis; wat over het einde valt, komt aan het begin terug.
  function plaats(lus, startSec, duurSec, pan, f) {
    const [L, R] = lus, n = L.length, m = Math.floor(duurSec * SR);
    const s = Math.floor(startSec * SR);
    const gl = Math.cos(((pan + 1) * Math.PI) / 4);
    const gr = Math.sin(((pan + 1) * Math.PI) / 4);
    for (let i = 0; i < m; i++) {
      const v = f(i / SR, i), j = (s + i) % n;
      L[j] += v * gl;
      R[j] += v * gr;
    }
  }

  function meng(...delen) {
    const uit = stereo(delen[0][0][0].length);
    for (const [lus, sterkte] of delen)
      for (let c = 0; c < 2; c++)
        for (let i = 0; i < uit[c].length; i++) uit[c][i] += lus[c][i] * sterkte;
    return uit;
  }

  // Eenvoudige ruimte: een handvol gedempte echo's, kruislings over links en rechts.
  function galm(lus, sterkte) {
    const n = lus[0].length, uit = [lus[0].slice(), lus[1].slice()];
    const tikken = [0.031, 0.053, 0.087, 0.131, 0.197, 0.283, 0.391];
    for (let c = 0; c < 2; c++) {
      tikken.forEach((t, k) => {
        const bron = lus[(c + k) % 2], d = Math.floor((t + c * 0.007) * SR);
        const g = sterkte * Math.pow(0.72, k);
        let y = 0;
        for (let i = 0; i < n; i++) {
          y += 0.35 * (bron[(i - d + n) % n] - y);
          uit[c][i] += y * g;
        }
      });
    }
    return uit;
  }

  // ---- de geluiden: [lengte van de lus in seconden, luidheid (RMS), recept] ----
  const recepten = {
    regen: [23, 0.1, (n, sec) => {
      const ruis = stereoBed(n, (m) => filter(filter(wit(m), 'hoog', 700), 'laag', 7000));
      const laag = stereoBed(n, (m) => filter(roze(m), 'laag', 500));
      const druppels = stereo(n);
      for (let k = 0; k < sec * 110; k++) {
        const f = tussen(1200, 5500), a = Math.pow(rnd(), 3) * 0.5, d = tussen(150, 500);
        plaats(druppels, rnd() * sec, 0.025, tussen(-1, 1), (t) => a * Math.sin(TAU * f * t) * Math.exp(-t * d));
      }
      return meng([ruis, 0.22], [laag, 0.25], [druppels, 0.8]);
    }],

    onweer: [47, 0.09, (n, sec) => {
      const verte = stereoBed(n, (m) => {
        const z = zwerf(m, 3);
        return filter(bruin(m), 'laag', 110).map((v, i) => v * (0.2 + z(i)));
      });
      const slagen = stereo(n);
      const aantal = 4;
      for (let k = 0; k < aantal; k++) {
        const duur = tussen(7, 10), m = Math.floor(duur * SR), dichtbij = tussen(0.35, 1);
        const rommel = zwerf(m, 0.28);
        const x = filter(wit(m), 'laag', (i) => 70 + 1100 * dichtbij * Math.exp((-i / SR) * 1.6), 0.6);
        plaats(slagen, ((k + tussen(0.1, 0.6)) / aantal) * sec, duur, tussen(-0.6, 0.6), (t, i) =>
          x[i] * (0.4 + 0.6 * dichtbij) * 3 * Math.min(1, t / 0.06) * Math.exp(-t * 0.55) *
          (0.25 + rommel(i)) * Math.min(1, (duur - t) / 1));
      }
      return meng([verte, 0.35], [slagen, 1]);
    }],

    wind: [37, 0.09, (n) => stereoBed(n, (m) => {
      const vlaag = zwerf(m, 2.7), klein = zwerf(m, 0.6);
      const x = roze(m);
      const romp = filter(x, 'band', (i) => 160 + 620 * vlaag(i) + 90 * klein(i), 0.9);
      const fluit = filter(x, 'band', (i) => 520 + 700 * vlaag(i), 14);
      return romp.map((v, i) => {
        const a = vlaag(i);
        return (v + fluit[i] * 0.5 * a) * (0.18 + a * a + 0.15 * klein(i));
      });
    })],

    zee: [41, 0.1, (n, sec) => {
      const golven = [], aantal = 5;
      for (let k = 0; k < aantal; k++)
        golven.push([((k + tussen(0, 0.35)) / aantal) * sec, tussen(0.6, 1), tussen(2.2, 3.4), tussen(-0.25, 0.25)]);
      // Hoogte van de branding op tijd t; rolt langzaam aan en loopt lang uit.
      const hoogte = (t, kant) => {
        let h = 0;
        for (const [start, sterk, op, scheef] of golven) {
          const d = (((t - start - scheef * kant) % sec) + sec) % sec;
          h += sterk * (d < op ? Math.pow(d / op, 2.4) : Math.exp(-(d - op) * 0.42));
        }
        return h;
      };
      let kant = -1;
      return stereoBed(n, (m) => {
        const k = kant;
        kant = 1;
        const h = (i) => Math.min(1.2, hoogte(i / SR, k));
        const schuim = filter(roze(m), 'laag', (i) => 260 + 4200 * Math.pow(h(i), 1.5));
        const diep = filter(bruin(m), 'laag', 180);
        return schuim.map((v, i) => v * (0.08 + h(i)) + diep[i] * 0.12);
      });
    }],

    beek: [19, 0.08, (n, sec) => {
      const stroom = stereoBed(n, (m) => {
        const z = zwerf(m, 0.4);
        return filter(roze(m), 'band', (i) => 700 + 500 * z(i), 0.8);
      });
      const bellen = stereo(n);
      for (let k = 0; k < sec * 75; k++) {
        const f = 350 * Math.pow(2, rnd() * 2.2), stijg = tussen(1, 7), d = tussen(25, 90);
        const a = Math.pow(rnd(), 2) * 0.5;
        plaats(bellen, rnd() * sec, 0.11, tussen(-0.9, 0.9), (t) =>
          a * Math.sin(TAU * f * (t + stijg * t * t)) * Math.exp(-t * d) * Math.min(1, t * 700));
      }
      return meng([stroom, 0.4], [bellen, 0.9]);
    }],

    vogels: [43, 0.045, (n, sec) => {
      const lus = stereo(n);
      for (let v = 0; v < 6; v++) {
        const basis = tussen(2300, 4600), pan = tussen(-0.95, 0.95), ver = tussen(0.25, 1);
        // Elke vogel heeft een eigen motief dat met kleine afwijkingen terugkomt.
        const motief = Array.from({ length: Math.floor(tussen(2, 6)) }, () => ({
          f: basis * tussen(0.8, 1.3), zwaai: tussen(-900, 900), duur: tussen(0.05, 0.17),
          tril: rnd() < 0.35 ? tussen(25, 45) : 0, rust: tussen(0.03, 0.12),
        }));
        for (let start = tussen(0, 6); start < sec; start += tussen(4, 9)) {
          let t0 = start;
          for (const toon of motief) {
            const s = tussen(0.96, 1.04);
            plaats(lus, t0, toon.duur, pan, (t) => {
              const p = t / toon.duur;
              const wob = toon.tril ? 6 * Math.sin(TAU * toon.tril * t) : 0;
              return ver * 0.4 * Math.sin(TAU * (toon.f * s * t + (toon.zwaai * t * p) / 2) + wob) * Math.pow(Math.sin(Math.PI * p), 1.3);
            });
            t0 += toon.duur + toon.rust;
          }
        }
      }
      return galm(lus, 0.35);
    }],

    krekels: [29, 0.035, (n, sec) => {
      const lus = stereo(n);
      for (let k = 0; k < 6; k++) {
        const f = tussen(3900, 5000), pan = tussen(-1, 1), a = tussen(0.15, 0.6);
        const aantal = Math.round(sec * tussen(1.4, 2.6)), fase = rnd() * sec;
        const stilte = zwerf(n, 5);
        for (let c = 0; c < aantal; c++) {
          const start = (fase + (c * sec) / aantal + tussen(0, 0.02)) % sec;
          if (stilte(start * SR) < 0.25) continue;
          for (let p = 0; p < 4; p++)
            plaats(lus, start + p * 0.036, 0.024, pan, (t) =>
              a * Math.sin(TAU * f * t) * Math.pow(Math.sin((Math.PI * t) / 0.024), 2));
        }
      }
      return galm(lus, 0.15);
    }],

    geroezemoes: [31, 0.085, (n, sec) => {
      const klinkers = [[730, 1090], [570, 840], [300, 870], [390, 1990], [270, 2290], [530, 1840], [440, 1020], [490, 1350]];
      const stemmen = stereo(n);
      for (let v = 0; v < 14; v++) {
        const toon = v % 2 ? tussen(95, 135) : tussen(170, 225);
        const maat = v % 2 ? 1 : 1.15, pan = tussen(-0.95, 0.95), ver = tussen(0.35, 1);
        const m = n - SR; // laat een seconde lucht zodat zinnen netjes uitlopen
        const lucht = new Float32Array(m), f1 = new Float32Array(m), f2 = new Float32Array(m);
        const hoog = zwerf(m, 0.35);
        let i = Math.floor(tussen(0, 2.5) * SR), fase = 0;
        while (i < m - SR) {
          const lettergrepen = Math.floor(tussen(4, 16)), begin = i;
          for (let s = 0; s < lettergrepen && i < m - SR / 2; s++) {
            const duur = Math.floor(tussen(0.11, 0.24) * SR), [a, b] = kies(klinkers), sterk = tussen(0.45, 1);
            const sis = rnd() < 0.3 ? 0.35 : 0.04, daling = 1 - 0.012 * s;
            for (let j = 0; j < duur && i < m; j++, i++) {
              const p = j / duur;
              fase += (toon * daling * (0.85 + 0.35 * hoog(i))) / SR;
              fase -= Math.floor(fase);
              const puls = fase < 0.6 ? Math.sin((Math.PI * fase) / 0.6) - 0.6 : -0.6;
              const adem = (rnd() * 2 - 1) * (p < 0.25 ? sis : 0.04);
              lucht[i] = (puls + adem) * sterk * Math.pow(Math.sin(Math.PI * p), 0.7);
              f1[i] = a * maat;
              f2[i] = b * maat;
            }
          }
          const einde = Math.min(m, i + Math.floor(tussen(0.3, 2.8) * SR));
          for (; i < einde; i++) { f1[i] = 500; f2[i] = 1400; }
          if (i === begin) break;
        }
        const glad = (f) => { let y = 500; return (j) => (y += 0.12 * ((f[j] || 500) - y)); };
        const x1 = filter(lucht, 'band', glad(f1), 6), x2 = filter(lucht, 'band', glad(f2), 9);
        plaats(stemmen, rnd() * sec, m / SR, pan, (t, j) => ver * (x1[j] + 0.75 * x2[j]));
      }
      const servies = stereo(n);
      for (let k = 0; k < 13; k++) {
        const f = tussen(2100, 4300), a = tussen(0.05, 0.22);
        plaats(servies, rnd() * sec, 0.35, tussen(-0.8, 0.8), (t) =>
          a * Math.exp(-t * 17) * (Math.sin(TAU * f * t) + 0.6 * Math.sin(TAU * f * 1.52 * t) + 0.3 * Math.sin(TAU * f * 2.31 * t)));
      }
      const zaal = stereoBed(n, (m) => filter(roze(m), 'laag', 420));
      return meng([galm(stemmen, 0.6), 0.5], [galm(servies, 0.5), 0.35], [zaal, 0.12]);
    }],

    vuur: [27, 0.075, (n, sec) => {
      const gloed = stereoBed(n, (m) => {
        const z = zwerf(m, 0.35), x = filter(bruin(m), 'laag', 320), h = filter(roze(m), 'hoog', 1800);
        return x.map((v, i) => v * (0.35 + 0.6 * z(i)) + h[i] * 0.05 * (0.4 + z(i)));
      });
      const knap = stereo(n);
      const tik = (t0, a) => {
        const f = tussen(900, 4800), d = tussen(180, 900);
        plaats(knap, t0, 0.03, tussen(-0.7, 0.7), (t) => a * Math.exp(-t * d) * (0.6 * (rnd() * 2 - 1) + 0.6 * Math.sin(TAU * f * t)));
      };
      for (let k = 0; k < sec * 9; k++) tik(rnd() * sec, 0.1 + 0.7 * Math.pow(rnd(), 4));
      for (let k = 0; k < sec * 0.7; k++) {
        const t0 = rnd() * sec;
        for (let j = 0; j < tussen(4, 14); j++) tik(t0 + rnd() * 0.3, tussen(0.1, 0.8));
      }
      return meng([gloed, 0.45], [knap, 1.4]);
    }],

    trein: [32, 0.1, (n, sec) => {
      const rollen = stereoBed(n, (m) => {
        const z = zwerf(m, 1.8), a = filter(bruin(m), 'laag', 260), b = filter(roze(m), 'band', 620, 0.8);
        return a.map((v, i) => v * 0.8 + b[i] * (0.15 + 0.2 * z(i)));
      });
      const wielen = stereo(n), maat = 1.6;
      for (let t0 = 0; t0 < sec - 0.01; t0 += maat)
        for (const [dt, a] of [[0, 1], [0.17, 0.8], [0.74, 0.65], [0.91, 0.5]]) {
          const f = tussen(82, 96), g = a * tussen(0.8, 1.05);
          plaats(wielen, t0 + dt + tussen(0, 0.008), 0.22, dt < 0.5 ? -0.25 : 0.25, (t) =>
            g * Math.min(1, t * 400) * (Math.sin(TAU * f * t) * Math.exp(-t * 24) + 0.35 * Math.sin(TAU * 410 * t) * Math.exp(-t * 55) + 0.22 * (rnd() * 2 - 1) * Math.exp(-t * 70)));
        }
      return meng([rollen, 0.6], [wielen, 0.55]);
    }],

    ventilator: [17, 0.09, (n) => {
      const lucht = stereoBed(n, (m) => filter(roze(m), 'laag', 1300));
      const brom = stereo(n); // hele frequenties, dus de lus sluit precies
      for (let c = 0; c < 2; c++)
        for (let i = 0; i < n; i++) {
          const t = i / SR;
          const blad = 1 + 0.12 * Math.sin(TAU * 23 * t + c);
          lucht[c][i] *= blad;
          brom[c][i] = blad * (Math.sin(TAU * 92 * t) + 0.5 * Math.sin(TAU * 184 * t + 1) + 0.2 * Math.sin(TAU * 276 * t + 2));
        }
      return meng([lucht, 0.6], [brom, 0.035]);
    }],

    toetsen: [33, 0.03, (n, sec) => {
      const lus = stereo(n);
      const aanslag = (t0, a, pan, zwaar) => {
        const f = zwaar ? tussen(170, 230) : tussen(280, 520), h = tussen(1700, 3200);
        plaats(lus, t0, 0.07, pan, (t) =>
          a * (0.5 * Math.sin(TAU * f * t) * Math.exp(-t * 75) + 0.22 * Math.sin(TAU * h * t) * Math.exp(-t * 210) + 0.4 * (rnd() * 2 - 1) * Math.exp(-t * 330)));
      };
      let t = 0.4;
      while (t < sec - 2) {
        for (let k = 0, m = tussen(6, 34); k < m && t < sec - 1; k++) {
          const spatie = rnd() < 0.17, pan = spatie ? 0 : tussen(-0.35, 0.35), a = tussen(0.45, 0.8) * (spatie ? 1.2 : 1);
          aanslag(t, a, pan, spatie);
          aanslag(t + tussen(0.06, 0.1), a * 0.28, pan, false);
          t += tussen(0.085, 0.21) + (spatie ? tussen(0, 0.12) : 0);
        }
        t += tussen(0.5, 2.6);
      }
      return galm(lus, 0.12);
    }],

    kat: [28, 0.085, (n, sec) => {
      const lus = stereo(n);
      const adem = 3.5; // in en uit; acht ademhalingen per lus
      for (let c = 0; c < sec / adem; c++)
        for (const [begin, duur, tempo, sterk, kleur] of [[0, 1.55, 27, 0.75, 1.18], [1.68, 1.72, 24, 1, 1]])
          for (let t = 0; t < duur; t += 1 / (tempo * tussen(0.97, 1.03))) {
            const a = sterk * Math.pow(Math.sin((Math.PI * (t + 0.02)) / (duur + 0.04)), 0.5) * tussen(0.75, 1);
            plaats(lus, c * adem + begin + t, 0.045, 0, (u) =>
              a * Math.min(1, u * 500) * (Math.sin(TAU * 74 * kleur * u) * Math.exp(-u * 45) + 0.55 * Math.sin(TAU * 215 * kleur * u) * Math.exp(-u * 75) +
                0.3 * Math.sin(TAU * 470 * kleur * u) * Math.exp(-u * 110) + 0.12 * (rnd() * 2 - 1) * Math.exp(-u * 60)));
          }
      return galm(lus, 0.08);
    }],

    bruin: [31, 0.12, (n) => stereoBed(n, (m) => filter(bruin(m), 'hoog', 25))],

    roze: [29, 0.085, (n) => stereoBed(n, roze)],

    schaal: [48, 0.07, (n, sec) => {
      const lus = stereo(n);
      const tonen = [174, 208.8, 261, 174, 232, 139.2];
      tonen.forEach((f, k) => {
        const t0 = (k * sec) / tonen.length + tussen(0, 1.2), pan = tussen(-0.4, 0.4);
        // Elke deeltoon bestaat uit twee bijna gelijke tonen: dat geeft de zweving.
        for (const [r, a, d] of [[1, 1, 0.24], [2.71, 0.4, 0.42], [5.12, 0.13, 0.85], [8.1, 0.04, 1.8]]) {
          const zweef = tussen(0.35, 0.9);
          plaats(lus, t0, 18, pan * r * 0.3, (t) =>
            0.3 * a * Math.min(1, t / 0.03) * Math.min(1, (18 - t) / 2) * Math.exp(-t * d) *
            (Math.sin(TAU * f * r * t) + 0.7 * Math.sin(TAU * (f * r + zweef) * t)));
        }
      });
      return galm(lus, 0.3);
    }],
  };

  // Brengt een lus op de gewenste luidheid en rondt uitschieters zacht af.
  function afwerken(lus, rms) {
    let som = 0;
    for (const k of lus) for (let i = 0; i < k.length; i++) som += k[i] * k[i];
    const g = rms / Math.sqrt(som / (2 * lus[0].length) || 1);
    for (const k of lus)
      for (let i = 0; i < k.length; i++) {
        const v = k[i] * g, a = Math.abs(v);
        k[i] = a < 0.5 ? v : Math.sign(v) * (0.5 + 0.45 * Math.tanh((a - 0.5) / 0.45));
      }
    return lus;
  }

  function maak(id, zaad) {
    zaai(zaad);
    const [sec, rms, recept] = recepten[id];
    return afwerken(recept(sec * SR, sec), rms);
  }

  return { SR, ids: Object.keys(recepten), maak, luidheid: (id) => recepten[id][1] };
}

if (typeof module !== 'undefined') module.exports = { geluidFabriek };
