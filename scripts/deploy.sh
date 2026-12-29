#!/usr/bin/env bash
# Zet het spel online op Cloudflare Pages + D1.
# Wordt automatisch uitgevoerd door de GitHub-actie (.github/workflows/deploy.yml),
# maar werkt ook lokaal na `npx wrangler login`:  npm run deploy
#
# Doet alles wat nodig is, ook de allereerste keer:
#   1. maakt het Pages-project aan als het nog niet bestaat
#   2. zet de beheerderssleutel (ADMIN_KEY) als die is meegegeven
#   3. zoekt de D1-database (of maakt ze aan in West-Europa) en vult naam + id in wrangler.toml in;
#      staat de oude database nog in Oost-Amerika, dan wordt ze eerst verhuisd (scripts/d1-move.sh)
#   4. voert nieuwe database-migraties uit (map migrations/)
#   5. publiceert de map public/ + functions/ als productieversie (met public/version.txt, zie main.js)
#   6. zet de meldingen-worker (cron/, elke minuut) online; lukt dat niet, dan gaat de rest gewoon door
set -euo pipefail
cd "$(dirname "$0")/.."

PROJECT="${PAGES_PROJECT:-rijken-van-de-vallei}"
# De database staat in West-Europa, dicht bij de spelers. Tot december 2026 stond ze in Oost-Amerika ('rijken-db'):
# zolang die bestaat en de verhuis nog niet gebeurde, verhuist deze deploy ze (zie scripts/d1-move.sh).
DB="${D1_DATABASE:-rijken-db-eu}"
OLD_DB="${D1_OLD_DATABASE:-rijken-db}"
LOCATION="${D1_LOCATION:-weur}"
W=(npx --no-install wrangler)
[ -n "${WRANGLER:-}" ] && W=("$WRANGLER") # enkel om te testen

# haalt een JSON-lijst uit de uitvoer van wrangler (die soms tekst ervoor zet)
json_find() { # $1 = sleutel om op te zoeken, $2 = waarde, $3 = sleutel om terug te geven
  node -e '
    let s = "";
    process.stdin.on("data", (d) => (s += d)).on("end", () => {
      const a = s.indexOf("["), b = s.lastIndexOf("]");
      if (a < 0 || b < a) process.exit(0);
      const list = JSON.parse(s.slice(a, b + 1));
      const hit = list.find((x) => x[process.argv[1]] === process.argv[2]);
      if (hit) console.log(hit[process.argv[3]]);
    });' "$1" "$2" "$3"
}
db_id() { "${W[@]}" d1 list --json | json_find name "$1" uuid; }

# shellcheck source=scripts/d1-move.sh
source scripts/d1-move.sh
# shellcheck source=scripts/prev-civs.sh
source scripts/prev-civs.sh

echo "▶ Pages-project '$PROJECT' controleren…"
if [ -z "$("${W[@]}" pages project list --json | json_find "Project Name" "$PROJECT" "Project Name")" ]; then
  echo "  bestaat nog niet, wordt aangemaakt"
  "${W[@]}" pages project create "$PROJECT" --production-branch main
fi

if [ -n "${ADMIN_KEY:-}" ]; then
  echo "▶ Beheerderssleutel instellen…"
  printf '%s' "$ADMIN_KEY" | "${W[@]}" pages secret put ADMIN_KEY --project-name "$PROJECT" >/dev/null
fi

echo "▶ Database '$DB' zoeken…"
DB_ID="$(db_id "$DB")"
OLD_ID="$(db_id "$OLD_DB")"
if [ -n "$OLD_ID" ] && ! moved; then
  move_db
  if [ "$DEFERRED" = 1 ]; then
    DB="$OLD_DB"   # uitgesteld: deze keer nog de oude database
    DB_ID="$OLD_ID"
  fi
elif [ -z "$DB_ID" ]; then
  echo "  bestaat nog niet, wordt aangemaakt in $LOCATION"
  "${W[@]}" d1 create "$DB" --location "$LOCATION" >/dev/null
  DB_ID="$(db_id "$DB")"
fi
[ -n "$DB_ID" ] || { echo "Kon de database niet vinden of aanmaken." >&2; exit 1; }
echo "  '$DB', id: $DB_ID"
for f in wrangler.toml cron/wrangler.toml; do
  sed -i.bak -E "s/^database_name = \".*\"/database_name = \"$DB\"/; s/^database_id = \".*\"/database_id = \"$DB_ID\"/" "$f" && rm -f "$f.bak"
done

echo "▶ Database-migraties uitvoeren…"
"${W[@]}" d1 migrations apply DB --remote
prev_civs || echo "::warning::De volkeren van vorig seizoen konden niet overgenomen worden (de volgende deploy probeert het opnieuw)."

echo "▶ Publiceren…"
# versie voor de browser: een spel dat al lang openstaat, ziet zo dat er een nieuwe versie is en laadt opnieuw (main.js)
# hetzelfde nummer komt in de code zelf (build.js): zo merkt een browser ook dat hij oude code uit zijn cache draait
BUILD="$(git rev-parse --short=12 HEAD 2>/dev/null || true)"
BUILD="${BUILD:-$(date +%s)}"
printf '%s' "$BUILD" > public/version.txt
stamp() { sed -i.bak -E "s/^export const BUILD = '.*';/export const BUILD = '$1';/" public/js/build.js && rm -f public/js/build.js.bak; }
stamp "$BUILD"
"${W[@]}" pages deploy --project-name "$PROJECT" --branch main --commit-dirty=true \
  ${COMMIT_MSG:+--commit-message "$COMMIT_MSG"}
stamp ''   # in git blijft het leeg
after_publish

echo "✔ Online: https://$PROJECT.pages.dev"

echo "▶ Meldingen-worker (elke minuut) online zetten…"
if "${W[@]}" deploy --config cron/wrangler.toml; then
  echo "  ✔ meldingen worden elke minuut verstuurd"
else
  echo "::warning::De meldingen-worker kon niet online. Geef het Cloudflare-token ook het recht 'Account · Workers Scripts · Edit'. Tot dan gaan meldingen enkel uit als iemand het spel open heeft."
fi
