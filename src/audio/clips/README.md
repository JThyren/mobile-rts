# Inspelade ljud

De enda ljudfilerna i spelet (allt annat räknas fram i kod). Alla är CC0: fria att använda, ändra och sälja utan krav på
att nämna någon. Klippen kommer via ESC-50 (github.com/karolpiczak/ESC-50), vars LICENSE anger licensen per klipp.

| Fil | Inspelning | Av | Licens |
|---|---|---|---|
| `sheep1.wav` | "sheep pasture", freesound.org/people/odilonmarcenaro/sounds/121951 | odilonmarcenaro | CC0 |
| `sheep2.wav` – `sheep5.wav` | "Sheep_in_field", freesound.org/people/zwier/sounds/200329 | zwier | CC0 |

Bearbetning: ett bräk per fil, muller under 120 Hz borta, mjuk start och slut. Mono, 32 kHz, IMA ADPCM (4 bitar), ca 16 kB/s.
Ny fil: `ffmpeg -i in.wav -af "highpass=f=120,aresample=32000" -ac 1 -c:a adpcm_ima_wav namn.wav`, och en rad i `../clips.ts`.
