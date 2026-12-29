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

## Eén scène vervangen (zonder de stem opnieuw te maken)

Zo is op 25/12 de scène `bouwwerk` vernieuwd (de zin over overvallen klopte niet meer): `timeline.json` met enkel die scène (begin van elke zin: waar de ondertitel in het oude filmpje wisselt),
`render.mjs` voor die ene clip, en dan in het bestaande filmpje steken:

- De grens van een scène is het zwarte beeld. Knip met `-f segment -segment_format mp4 -segment_frames a,b -c copy` op sleutelbeelden; het stuk ertussen codeer je opnieuw, de rest blijft bit voor bit gelijk.
- Codeer het nieuwe stuk met dezelfde instellingen (`-preset slow -g 72 -keyint_min 24 -maxrate 3800k -bufsize 7600k`, twee rondes) en controleer dat SPS en PPS **gelijk** zijn aan die van de rest: x264 kiest de
  begin-QP in de PPS uit de eerste ronde, dus probeer daar een andere bitrate tot het klopt (de Safari-speler leest enkel de eerste PPS).
- Plak mp4-stukken met de concat-demuxer (`duration` erbij), nooit losse `.h264`: dan kloppen de tijdstempels niet.
- Geluid: knip in een stilte tussen twee zinnen (kruisfade van 0,24 s) en luister de naad na met Whisper. De hoofdstukken erna schuiven op; het filmpje krijgt een nieuwe naam.
- Klopt enkel een zinsdeel niet meer? Soms kan je het gewoon wegknippen (28/12, `avondklok`: 'kan niemand een aanval sturen' eruit, de juiste regel staat op het kaartje). Knip een geheel aantal beelden weg op
  een stil moment (kijk naar de energie per 20 ms), kruisfade van 0,05 s, en maak de scène even veel korter. Kop gelijk krijgen: ook `-refs 4 -level 4.0`, en de bitrate van het stuk variëren (1100-1300k klopte).

## Eén zin vervangen (28/12, zin `b2`: 'een derde minder' in plaats van 'half zoveel')

Zonder de scène opnieuw op te nemen, met de oude maat (`venv` buiten de repo; torch 2.16 mist `torch.jit.script`: zet er een lege functie voor in de plaats vóór `import voxcpm`):

- **Stem los van de muziek**: zoek met een kruiscorrelatie (60-500 Hz) waar de muziek in het filmpje ligt (tot op één monster) en trek ze er met de gemeten sterkte (±0,21) af. Wat overblijft, is de verteller met zijn zaal.
- **Zelfde stem**: VoxCPM2 met dat stuk als `prompt_wav_path` + `prompt_text` én `reference_wav_path` (geen omschrijving vooraan): even goed gelijkend als de oude zin (ECAPA 0,91). Met enkel `reference_wav_path` lukt het minder.
  Knip de rommel vóór de eerste klank weg, geef de zin dezelfde duur (`atempo` ≥ 0,93) en dezelfde klank (1/3 octaaf) en leg ze op de muziek, met de naden in de stiltes ervoor en erna.
- **Beeld**: decodeer het stuk tussen twee sleutelbeelden naar yuv420p, teken enkel de ondertitel (Chromium, EB Garamond 600) en het balkje opnieuw, en codeer met `-vf setsar=1 -chroma_sample_location center -b:v 2300k`
  (verder dezelfde instellingen): dan zijn SPS en PPS gelijk. Steek de pakketten van beeld en geluid met PyAV op hun plaats; de rest blijft bit voor bit gelijk. Geen tijden of hoofdstukken veranderen.

Muziek: Scott Buckley, https://www.scottbuckley.com.au, CC BY 4.0. Vermeld altijd de naam en de titels (eindbeeld van de film en `credit` in `films.js`).

## Kerstfilmpje (29/12: `kerstman-ontvoerd`, 1 minuut), op een Mac zonder Playwright of ffmpeg

Zelfde gereedschap, andere film: `page.html?film=kerst` gebruikt `kerst.js` (scènes) en `kerst.json` (duur en ondertitels). Zonder stem; de muziek is een eigen compositie die `kerstmuziek.mjs` uitrekent.

```bash
export FILM_DIR=/pad/buiten/de/repo; cd scripts/film
node towns.mjs yamato 121 14 && node towns.mjs vikings 156 14 && node towns.mjs greek 107 14   # en film/fonts/fonts.css
node server.mjs &                                    # dan in de browser, in vier tabbladen: /film/mac.html?film=kerst&w=0&of=4 (w = 0 tot 3)
node kerstmuziek.mjs $FILM_DIR/kerst.wav             # de tabbladen sturen elk beeld naar $FILM_DIR/beelden
swiftc -O mac.swift -o $FILM_DIR/mac && $FILM_DIR/mac $FILM_DIR/beelden $FILM_DIR/kerst.wav $FILM_DIR/film.mp4
```

Het slotfilmpje (`kerstman-bevrijd`, 29 s, te zien zodra een clan de Kerstman bevrijdde) gaat net zo, met `?film=bevrijd`, `bevrijd.json` en `kerstmuziek.mjs uit.wav bevrijd`; gebruik een eigen `FILM_DIR`, want de beelden heten hetzelfde.

Proefbeelden: `mac.html?film=kerst&proef=kooi:2.6,8.8;slot:3`. Eén scène opnieuw: `&sc=kooi`. Daarna in stukken zoals hierboven.
