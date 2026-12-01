# Verhuis van de D1-database naar een andere regio (wordt ingelezen door scripts/deploy.sh, niet apart uitvoeren).
#
# Een bestaande D1-database kan niet van regio veranderen. Daarom:
#   1. controleren of het nu kan: de online versie kent het onderhoud (migratie 0016) en er loopt geen slag (die kan niet
#      pauzeren). Zo niet: uitstellen (de deploy gaat gewoon door op de oude database; de volgende deploy probeert het
#      opnieuw). Wie online is, ziet even 'onderhoud'; legers onderweg en overvallen van barbaren pauzeren (zie reopen).
#      Allebei zo gevraagd.
#   2. een lege nieuwe database maken in $LOCATION
#   3. de oude in onderhoud zetten (world.maintenance = 1: de server antwoordt "even onderhoud", de cron doet niets),
#      het begin onthouden (config 'verhuis_pauze') en kort wachten tot lopende verzoeken klaar zijn
#   4. exporteren, importeren in de nieuwe, elke tabel natellen
#   5. de nieuwe markeren (config 'verhuisd_van'); deploy.sh publiceert dan met de nieuwe database
#   6. na het publiceren (move_done): de oude krijgt 'verhuisd_naar' en blijft in onderhoud als reservekopie; de nieuwe
#      gaat open (reopen: legers onderweg en overvallen schuiven op met de duur van het onderhoud)
# Mislukt er iets vóór het publiceren, dan zet move_abort alles terug: het spel draait verder op de oude database (ook
# daar schuiven de legers op). Het spel rekent alles uit de tijd: bouwen, trainen en grondstoffen lopen gewoon door.

# Wrangler zoekt een databasenaam eerst in wrangler.toml, waar 'rijken-db-eu' tijdens de deploy nog de nul-id heeft
# (1/12: de eerste verhuis importeerde zo naar database 00000000-…). Daarom hier een lege configuratie: elke naam wordt
# dan bij Cloudflare opgezocht.
NOCONF="$(mktemp -t rijken-geen-config-XXXXXX.toml)"
echo 'name = "rijken-d1-verhuis"' > "$NOCONF"
d1() { "${W[@]}" d1 "$@" --config "$NOCONF"; }

MOVING=0  # 1 = de oude staat in onderhoud en de nieuwe is nog niet online
MARKED=0  # 1 = de nieuwe kreeg (misschien) al 'verhuisd_van'
DEFERRED=0 # 1 = uitgesteld: deze deploy gebruikt nog de oude database

# alle rijen van de laatste SQL-opdracht als JSON. Probeert tot 4 keer (vlak na een import kan de database even niet
# antwoorden; elke vraag hier mag twee keer lopen) en toont de fout van wrangler als het niet lukt.
# D1Q_TRIES=1 d1q … voor een vraag die mag mislukken (bv. een tabel die nog niet bestaat).
d1q() { # $1 = databasenaam, $2 = SQL
  local out err k tries="${D1Q_TRIES:-4}"
  err="$(mktemp)"
  for ((k = 1; k <= tries; k++)); do
    if out="$(d1 execute "$1" --remote --json --command "$2" 2>"$err")"; then
      rm -f "$err"
      printf '%s' "$out" | node -e '
        let s = "";
        process.stdin.on("data", (d) => (s += d)).on("end", () => {
          const a = s.indexOf("["), b = s.lastIndexOf("]");
          const out = JSON.parse(s.slice(a, b + 1));
          console.log(JSON.stringify(out[out.length - 1].results || []));
        });'
      return $? # expliciet: een kale return in een trap (move_abort) geeft de status van vóór de trap terug
    fi
    [ "$tries" = 1 ] || echo "  D1-vraag op '$1' mislukt ($k/$tries): $({ printf '%s' "$out"; cat "$err"; } | tr '\n' ' ' | sed 's/\x1b\[[0-9;]*m//g; s/  */ /g' | cut -c1-400)" >&2
    [ "$k" = "$tries" ] || sleep 5
  done
  rm -f "$err"
  return 1
}

# de eerste waarde van de eerste rij (leeg als er niets is)
d1v() { # $1 = databasenaam, $2 = SQL
  d1q "$1" "$2" | node -e '
    let s = "";
    process.stdin.on("data", (d) => (s += d)).on("end", () => {
      const r = JSON.parse(s)[0];
      const v = r ? Object.values(r)[0] : null;
      console.log(v == null ? "" : String(v));
    });'
}

# Het spel weer openzetten. Alles wat op een klok wacht, stond tijdens het onderhoud stil en schuift op met de duur ervan
# (gevraagd 1/12: "laat aanvallen tijdelijk pauzeren, timers gaan kort op pauze" en "laat de overvallen pauzeren"):
#  - legers onderweg (aanvallen, verkenners, versterking, karavanen, terugkeer): vertrek en aankomst
#  - overvallen van barbaren (in towns.state, zie sim.js raidStart/scheduleRaid): een lopende overval (terr.camp.raid.start
#    en .at; niet als de speler ze zelf uitvecht: dat is een slag en die stelt de verhuis uit), anders de volgende
#    (terr.camp.next); en towns.raid_at (wanneer de cron de stad bekijkt). version + 1 zoals saveTown.
# Het begin staat in config 'verhuis_pauze' (zit mee in de kopie). Alles in één vraag; de EXISTS maakt opnieuw proberen
# veilig (zonder sleutel schuift niets meer). Expliciete returns: dit loopt ook in de trap (move_abort).
reopen() { # $1 = databasenaam
  local t0 p n
  t0="$(d1v "$1" "SELECT v FROM config WHERE k = 'verhuis_pauze'")" || return 1
  if [ -z "$t0" ]; then
    d1q "$1" "UPDATE world SET maintenance = 0 WHERE maintenance != 0" >/dev/null || return 1
    return 0
  fi
  p=$(($(now_ms) - t0))
  local key="EXISTS (SELECT 1 FROM config WHERE k = 'verhuis_pauze' AND v = '$t0')"
  local raid="json_extract(state, '\$.terr.camp.raid.at') > $t0 AND json_extract(state, '\$.terr.camp.raid.battle') IS NULL"
  local next="json_extract(state, '\$.terr.camp.raid') IS NULL AND json_extract(state, '\$.terr.camp.next') > $t0"
  n="$(d1q "$1" "SELECT (SELECT COUNT(*) FROM marches WHERE status IN ('out', 'back') AND arrive_at > $t0) AS m, (SELECT COUNT(*) FROM towns WHERE $raid) AS r, (SELECT COUNT(*) FROM towns WHERE $next) AS n")" || return 1
  d1q "$1" "UPDATE marches SET depart_at = depart_at + $p, arrive_at = arrive_at + $p WHERE status IN ('out', 'back') AND arrive_at > $t0 AND $key; UPDATE battles SET choose_until = choose_until + $p WHERE status = 'choose' AND $key; UPDATE towns SET state = json_set(state, '\$.terr.camp.raid.start', json_extract(state, '\$.terr.camp.raid.start') + $p, '\$.terr.camp.raid.at', json_extract(state, '\$.terr.camp.raid.at') + $p), version = version + 1 WHERE $raid AND $key; UPDATE towns SET state = json_set(state, '\$.terr.camp.next', json_extract(state, '\$.terr.camp.next') + $p), version = version + 1 WHERE $next AND $key; UPDATE towns SET raid_at = raid_at + $p WHERE raid_at > $t0 AND json_extract(state, '\$.terr.camp.raid.battle') IS NULL AND $key; UPDATE world SET maintenance = 0; DELETE FROM config WHERE k = 'verhuis_pauze'" >/dev/null || return 1
  echo "  ⏯ '$1' weer open na $((p / 1000)) s onderhoud. Stonden zolang stil en lopen nu verder: $(node -e '
    const r = JSON.parse(process.argv[1])[0];
    console.log(r.m + " leger(s) onderweg, " + r.r + " lopende overval(len), " + r.n + " geplande overval(len).");' "$n")"
  return 0
}

now_ms() { node -e 'console.log(Date.now())'; } # op de milliseconde (date +%N bestaat niet overal)

summary() { [ -n "${GITHUB_STEP_SUMMARY:-}" ] && echo "$1" >> "$GITHUB_STEP_SUMMARY" || true; }

# Is $DB al de verhuisde (gemarkeerde) database?
moved() { [ -n "$DB_ID" ] && [ -n "$(D1Q_TRIES=1 d1v "$DB" "SELECT v FROM config WHERE k = 'verhuisd_van'" 2>/dev/null || true)" ]; }

# Daarna is DB_ID de nieuwe database (klaar om te publiceren), of DEFERRED=1 (uitgesteld).
# Roep dit niet aan in een if-voorwaarde: daar werkt 'set -e' niet en zou een fout niet stoppen.
move_db() {
  echo "▶ Database verhuizen: '$OLD_DB' → '$DB' (regio $LOCATION)"
  if [ -n "$(d1v "$OLD_DB" "SELECT v FROM config WHERE k = 'verhuisd_naar'")" ]; then
    echo "::error::'$OLD_DB' is al verhuisd, maar '$DB' ontbreekt of is niet gemarkeerd. Niets gewijzigd; kijk dit na in het Cloudflare-dashboard."
    exit 1
  fi

  local now check reason
  now=$(($(date +%s) * 1000))
  check="$(d1q "$OLD_DB" "SELECT
      (SELECT COUNT(*) FROM d1_migrations WHERE name = '0016_maintenance.sql') AS ready,
      (SELECT COUNT(*) FROM battles WHERE status IN ('choose', 'live')) AS fights,
      (SELECT COUNT(*) FROM marches WHERE status IN ('out', 'back') AND arrive_at > $now) AS marching,
      (SELECT COUNT(*) FROM players WHERE bot = 0 AND last_seen > $now - 180000) AS online")"
  reason="$(node -e '
    const r = JSON.parse(process.argv[1])[0];
    const why = [];
    if (!r.ready) why.push("de online versie kent het onderhoud nog niet (komt met deze deploy)");
    if (r.fights) why.push(r.fights + " slag(en) bezig");
    console.log(why.join(", "));' "$check")"
  if [ -n "$reason" ]; then
    echo "  ⏸ uitgesteld: $reason. Het spel blijft (nog) op '$OLD_DB'; de volgende deploy probeert het opnieuw."
    summary "⏸ Verhuis naar $LOCATION uitgesteld: $reason."
    # nooit in onderhoud blijven hangen (bv. na een afgebroken poging): de oude database blijft de echte
    if [ "$(node -e 'console.log(JSON.parse(process.argv[1])[0].ready)' "$check")" != 0 ]; then
      reopen "$OLD_DB"
    fi
    DEFERRED=1
    return 0
  fi

  local online
  online="$(node -e 'console.log(JSON.parse(process.argv[1])[0].online)' "$check")"
  [ "$online" = 0 ] || echo "  $online speler(s) online: die zien even 'onderhoud' (verliezen niets)"
  echo "  $(node -e 'console.log(JSON.parse(process.argv[1])[0].marching)' "$check") leger(s) onderweg: die staan tijdens het onderhoud stil"

  # een onvolledige nieuwe database van een eerdere poging: weg ermee, tenzij er al gespeeld werd (dan niet aanraken)
  if [ -n "$DB_ID" ]; then
    local nseen oseen
    nseen="$(D1Q_TRIES=1 d1v "$DB" "SELECT MAX(last_seen) FROM players" 2>/dev/null || true)"
    oseen="$(d1v "$OLD_DB" "SELECT MAX(last_seen) FROM players")"
    if [ -n "$nseen" ] && [ "${nseen:-0}" -gt "${oseen:-0}" ]; then
      echo "::error::'$DB' bestaat al en heeft nieuwere gegevens dan '$OLD_DB'. Niets gewijzigd; kijk dit na in het Cloudflare-dashboard."
      exit 1
    fi
    echo "  onvolledige '$DB' van een eerdere poging verwijderen"
    d1 delete "$DB" -y >/dev/null
  fi
  echo "  nieuwe database '$DB' maken in $LOCATION"
  d1 create "$DB" --location "$LOCATION" >/dev/null
  DB_ID="$(db_id "$DB")"
  [ -n "$DB_ID" ] || { echo "::error::Kon '$DB' niet aanmaken." >&2; exit 1; }
  d1 info "$DB" --json 2>/dev/null | node -e '
    let s = "";
    process.stdin.on("data", (d) => (s += d)).on("end", () => {
      try {
        const i = JSON.parse(s.slice(s.indexOf("{"), s.lastIndexOf("}") + 1));
        console.log("  id: " + (i.uuid || "?") + ", regio: " + (i.running_in_region || i.primary_location_hint || "onbekend"));
      } catch { /* enkel ter info */ }
    });' || true

  # vanaf hier: bij een fout zet move_abort alles terug
  trap move_abort EXIT
  trap 'exit 1' INT TERM
  MOVING=1
  echo "  '$OLD_DB' in onderhoud zetten en ${MOVE_WAIT:-20} s wachten op lopende verzoeken…"
  d1q "$OLD_DB" "UPDATE world SET maintenance = 1; INSERT OR REPLACE INTO config (k, v) VALUES ('verhuis_pauze', '$(now_ms)')" >/dev/null
  sleep "${MOVE_WAIT:-20}"

  local dump
  dump="$(mktemp -t rijken-dump-XXXXXX.sql)"
  echo "  exporteren…"
  d1 export "$OLD_DB" --remote --output "$dump" >/dev/null
  echo "  $(wc -c < "$dump") bytes; importeren in '$DB'…"
  d1 execute "$DB" --remote --file "$dump" -y >/dev/null
  rm -f "$dump"

  echo "  natellen…"
  local count a b
  # één SELECT met een subvraag per tabel (geen UNION ALL: D1 weigert dat bij meer dan een paar delen)
  count="$(d1q "$OLD_DB" "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY name" | node -e '
    let s = "";
    process.stdin.on("data", (d) => (s += d)).on("end", () => {
      const cols = JSON.parse(s).map((r) => `(SELECT COUNT(*) FROM "${r.name}") AS "${r.name}"`);
      cols.push(`(SELECT COALESCE(SUM(LENGTH(state)), 0) FROM towns) AS "towns.state"`);
      console.log("SELECT " + cols.join(", "));
    });')"
  a="$(d1q "$OLD_DB" "$count")"
  b="$(d1q "$DB" "$count")"
  if [ "$a" != "$b" ]; then
    echo "  oud:   $a"
    echo "  nieuw: $b"
    echo "::error::De kopie verschilt van het origineel."
    exit 1
  fi
  echo "  ✔ $(node -e '
    const r = JSON.parse(process.argv[1])[0];
    const t = Object.keys(r).filter((k) => k !== "towns.state");
    console.log(t.length + " tabellen, " + t.reduce((s, k) => s + r[k], 0) + " rijen");' "$a"), alles gelijk"

  MARKED=1
  # nog niet openzetten: dat doet after_publish na het publiceren (reopen, met de pauze van de legers)
  d1q "$DB" "INSERT OR REPLACE INTO config (k, v) VALUES ('verhuisd_van', '$OLD_ID')" >/dev/null
  return 0
}

# na het publiceren (deploy.sh): bij een verhuis de nieuwe openzetten, de oude blijft in onderhoud als reservekopie.
# Zonder verhuis: raakte een eerdere verhuis na het publiceren niet meer open, dan nu alsnog.
after_publish() {
  if [ "$MOVING" != 1 ]; then
    if [ -n "$OLD_ID" ] && [ "$DB" != "$OLD_DB" ]; then reopen "$DB"; fi
    return 0
  fi
  MOVING=0
  trap - EXIT INT TERM
  d1q "$OLD_DB" "INSERT OR REPLACE INTO config (k, v) VALUES ('verhuisd_naar', '$DB_ID')" >/dev/null \
    || echo "::warning::Kon '$OLD_DB' niet markeren als verhuisd (niet erg: ze blijft in onderhoud)."
  if ! reopen "$DB"; then
    echo "::error::'$DB' staat online maar nog in onderhoud: start de deploy opnieuw (Actions → Run workflow); die zet ze open."
    exit 1
  fi
  echo "✔ Verhuisd: het spel gebruikt nu '$DB' ($LOCATION). '$OLD_DB' blijft als reservekopie (in onderhoud) en mag later weg."
  summary "✅ Database verhuisd naar $LOCATION (\`$DB\`). De oude \`$OLD_DB\` blijft als reservekopie."
}

# iets mislukte vóór het publiceren: terug naar de oude database
move_abort() {
  [ "$MOVING" = 1 ] || return 0
  MOVING=0
  set +e
  echo "::error::Verhuis mislukt; het spel blijft op '$OLD_DB'."
  if [ "$MARKED" = 1 ] && ! d1q "$DB" "DELETE FROM config WHERE k = 'verhuisd_van'" >/dev/null; then
    echo "::error::Kon '$DB' niet terugzetten. '$OLD_DB' blijft daarom in onderhoud: start de deploy opnieuw (Actions → Run workflow); die zet het spel op '$DB', waar alles al in staat."
    return 0
  fi
  if reopen "$OLD_DB"; then
    echo "  '$OLD_DB' is weer open."
  else
    echo "::error::Kon het onderhoud op '$OLD_DB' niet uitzetten: start de deploy opnieuw (Actions → Run workflow)."
  fi
  summary "❌ Verhuis naar $LOCATION mislukt; het spel draait verder op \`$OLD_DB\`."
}
