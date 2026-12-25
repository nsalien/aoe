# Zelf een filmpje maken

Hiermee werd het filmpje van seizoen 2 gemaakt (`public/js/films.js`, 25 december 2026), in het Nederlands en het Engels. Het zijn de **echte spelweergaven** (`TownView`, `WorldView`,
`SiegeView`) op een eigen klok: elk beeld is precies 1/24 s later, hoe lang het tekenen ook duurt. Niets hiervan gaat naar de website.

Een eerste versie duurde 8 minuten; dat was te lang. Hou het bij het doel en het nieuws (nu ±4 minuten, 450 woorden; langer kijkt niemand). De scènes van de lange versie (stad, tijdperken,
gebied, leger, muur, …) staan nog in de git-geschiedenis: `git show 2c02ce6:scripts/film/scenes2.js` en `scenes3.js`.

| Bestand | Wat |
|---|---|
| `script.json`, `script_en.json` | de tekst, zin per zin (`sc` = scène). Cijfers altijd nakijken in `public/shared/rules.js` én in de opties van de lopende wereld (`world.opts`) |
| `towns.mjs` | een volledige stad per volk, gegroeid met het botbrein (`data/<volk>-<seed>.json`) |
| `stem.py` | de verteller: VoxCPM2 (Apache 2.0) met een ontworpen stem, geen kopie van iemand. Elke zin wordt nageluisterd met Whisper (tekst, toonhoogte, tempo) en opnieuw gemaakt als er iets niet klopt |
| `timeline.py` | duur van de zinnen en tijdstip van elk woord → scènes, ondertitels, `timeline.json` |
| `kort.js` | de scènes van de film. `cue(tl, zin, woord)` = het moment waarop een woord gezegd wordt |
| `taal_en.json` | de Engelse versie: elke tekst in beeld (`t`, en `re` voor teksten met een getal) en bij welk Engels woord een beeld verschijnt (`cues`). `L.missing` in de browser = wat nog niet vertaald is |
| `scenes.js`, `main.js`, `lib.js`, `page.html` | gereedschap voor de scènes: camera, steden, wereldkaart en slagen klaarzetten, kaartjes, titels, ondertitels |
| `server.mjs` | geeft de film en het spel aan de browser (met scherpere figuren dan in het spel) |
| `shot.mjs` | proefbeelden: `node shot.mjs <scène> 3,8.5` |
| `render.mjs`, `loop.py` | alle scènes opnemen, beeld per beeld (Playwright → ffmpeg) |
| `mix.py` | stem, galm, muziek per scène (zakt onder de stem) en klappen |

## Volgorde

```bash
export FILM_DIR=/pad/buiten/de/repo      # alles wat gemaakt wordt: film/{data,fonts,clips}, tts/{model,whisper,out}, music/src
export TAAL=nl                           # of en: dan script_en.json, film_en/ en tts/out_en/ (steden en lettertypes blijven in film/)
cd scripts/film
node towns.mjs greek 107 18 6            # en (zonder de 6) egypt 114, yamato 121, babylon 128, persia 135, chinese 142, turks 149, vikings 156
# film/fonts/fonts.css: Cinzel, Inter en EB Garamond (woff2 van Google Fonts)
python stem.py                           # pip install torch voxcpm faster-whisper librosa; modellen openbmb/VoxCPM2 en Systran/faster-whisper-large-v3
python timeline.py && (node server.mjs &)
python loop.py a & python loop.py b & python loop.py c &   # opnemen: ±0,3 s per beeld en per werker
python mix.py                            # muziek (mp3) in music/src -> film/mix_raw.wav
```

- De stem en de opname **niet tegelijk** laten lopen: ze zitten elkaar in de weg en dan valt de stem bijna stil. 4 minuten film = ±30 minuten stem en ±12 minuten opnemen op 4 kernen, per taal.
- Bekijk elke scène met `sheet.py` of een raster uit de clip, en luister de mix na met Whisper (verstaanbaar met muziek eronder?).
- Coderen: clips achter elkaar (`-f concat`), `libx264 -preset slow -b:v 1050k` in twee keer, AAC 128k, `-movflags +faststart`: ±35 MB voor 4 minuten op 1080p.
- In stukken: `split -b 4194304 -d -a 3 --additional-suffix=.bin film.mp4 public/media/<naam>/`, een stilstaand beeld in `public/media/<naam>.jpg`, en grootte, duur en
  hoofdstukken in `public/js/films.js` (zie CLAUDE.md, Filmpjes). `npm test` controleert of alles klopt.

Muziek: Scott Buckley, https://www.scottbuckley.com.au, CC BY 4.0. Vermeld altijd de naam en de titels (eindbeeld van de film en `credit` in `films.js`).
