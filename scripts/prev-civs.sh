# Eenmalig (wordt ingelezen door scripts/deploy.sh): welk volk had elke speler in het seizoen van december 2026?
#
# De loting van de volkeren (functions/lib/civdraw.js) geeft niemand het volk van vorig seizoen. /admin/reset bewaart dat sinds
# 23/12/2026 zelf in config 'civs:prev', maar het seizoen van december werd eerder gewist. De spelers van toen staan nog in de
# reservekopie van de verhuis ('$OLD_DB', 1/12/2026; wie later begon, zit er niet in). Bestaat 'civs:prev' al, dan gebeurt er niets.
# Namen komen nooit in de log (die is openbaar): daarom D1Q_TRIES=1, dan toont d1q geen fout met de opdracht erin.
prev_civs() {
  [ -n "$OLD_ID" ] && [ "$DB" != "$OLD_DB" ] || return 0
  local n list q="'"
  n="$(D1Q_TRIES=1 d1v "$DB" "SELECT COUNT(*) FROM config WHERE k = 'civs:prev'")" || return 1
  [ "$n" = 0 ] || return 0
  list="$(D1Q_TRIES=1 d1v "$OLD_DB" "SELECT json_group_object(p.name, json_extract(t.state, '\$.civ')) FROM players p JOIN towns t ON t.player_id = p.id WHERE p.bot = 0 AND json_extract(t.state, '\$.civ') IS NOT NULL")" || return 1
  [ -n "$list" ] && [ "$list" != "{}" ] || return 0
  D1Q_TRIES=1 d1q "$DB" "INSERT OR IGNORE INTO config (k, v) VALUES ('civs:prev', '${list//$q/$q$q}')" >/dev/null || return 1
  echo "  volkeren van vorig seizoen overgenomen uit '$OLD_DB'"
}
