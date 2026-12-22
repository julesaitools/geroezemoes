# Geroezemoes

Meng je eigen achtergrondgeluid uit zestien losse geluiden, elk met een eigen volumeschuif.

- Presets voor focus, productiviteit, ontspanning en slapen
- **Verras me** stelt een mix samen uit geluiden die bij elkaar passen
- Slaaptimer die het geluid in de laatste 45 seconden laat wegsterven; alleen speeltijd telt
- Eigen mixen bewaren (in de browser) en terug naar de vorige mix
- Het landschap toont wat je hoort

## Starten

Open `index.html` in een browser. Er is geen installatie of bouwstap nodig.

## Tests

```bash
npm test
```

## Opbouw

| Bestand | Inhoud |
| --- | --- |
| `geluiden.js` | berekent elk geluid als naadloze stereolus, zonder opnames |
| `mixen.js` | lijst van geluiden, presets en de verrassingsmix |
| `speler.js` | afspelen, volumes en slaaptimer (Web Audio) |
| `app.js` | bediening, tafereel en opslag |

Een geluid toevoegen: een recept in `geluiden.js`, een regel in `mixen.js` en eventueel een groep met `data-s="<id>"` in het tafereel van `index.html`.
