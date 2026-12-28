#!/usr/bin/env bash
# Neemt nieuwe commits van een werkbranch (bv. een Claude-sessie) over op main, zodat main altijd up to date is.
# Wordt uitgevoerd door de GitHub-actie (.github/workflows/deploy.yml).
#
# 1. Gewoon: cherry-pick, commit per commit.
#    - Commits die al op main staan (ook als ze eerder gecherry-pickt werden) worden overgeslagen.
#    - Merge-commits worden overgeslagen; hun inhoud komt via de gewone commits mee.
# 2. Lukt dat niet omdat main intussen veranderde, maar heeft de branch main al gemerged en het conflict opgelost? Dan komt de branch
#    met een merge-commit op main: git kent dan de oplossing uit de branch. (Vroeger probeerde het script hier telkens opnieuw de oude,
#    botsende commits en bleef het voor altijd vastlopen.) Hetzelfde als een merge in de branch met de hand geschreven inhoud bevat
#    die met de losse commits verloren zou gaan.
#    Enkel als de branch alles kent wat main al van haar overnam: anders kan een merge iets terugzetten dat intussen ongedaan gemaakt is.
# 3. Is het conflict nergens opgelost, dan stopt het script zonder iets op main te wijzigen.
# Schuift main op terwijl dit loopt, dan begint het opnieuw vanaf de nieuwe main.
#
# Gebruik: scripts/promote.sh <commit>   (standaard HEAD)
# Schrijft "changed=true|false" naar $GITHUB_OUTPUT als die bestaat. Tests: tests/promote.test.js
set -euo pipefail

SRC="$(git rev-parse "${1:-HEAD}")"
TARGET="${PROMOTE_TARGET:-main}"
OUT="${GITHUB_OUTPUT:-/dev/null}"
BRANCH="${GITHUB_REF_NAME:-$(git log -1 --format=%h "$SRC")}"
TRIES=4
SAME=20

title() { git log -1 --format='%h %s' "$1"; }

# Wat staat er al op main? Per regel "<commit van de branch of patch-id> <commit op main>":
# 1) commits die eerder overgenomen werden ("cherry picked from commit ...") en 2) de inhoud (patch-id) van recente commits.
# (de merge-commits van stap 2 noemen hun commits ook zo, maar die zitten zelf al in de geschiedenis van main)
read_target() {
  DONE="$(git log --format='@%H%n%B' -n 2000 "$TARGET" | sed -n -e '/^@[0-9a-f]\{40\}$/{s/^@//;h;}' \
    -e '/cherry picked from commit [0-9a-f]\{7,40\}/{s/.*cherry picked from commit \([0-9a-f]\{7,40\}\).*/\1/;G;s/\n/ /;p;}')"
  PATCHES="$(git log -p --no-merges -n 500 "$TARGET" | git patch-id --stable)"
}

# welke commit op main is de overgenomen versie van $1? (leeg = nog niet overgenomen)
taken_as() {
  local at pid
  at="$(awk -v c="$1" 'index(c, $1) == 1 { print $2; exit }' <<<"$DONE")"
  if [ -z "$at" ]; then
    pid="$(git show "$1" | git patch-id --stable | cut -d' ' -f1)"
    if [ -n "$pid" ]; then at="$(awk -v p="$pid" '$1 == p { print $2; exit }' <<<"$PATCHES")"; fi
  fi
  echo "$at"
}

# Staat er in een merge van de branch iets dat met de hand geschreven is (een opgelost conflict)?
hand_merged() {
  local m
  while read -r m; do
    [ -n "$m" ] || continue
    if [ -n "$(git show --remerge-diff --format= "$m")" ]; then return 0; fi
  done < <(git rev-list --merges "$SRC" --not "$TARGET")
  return 1
}

# Probeert de branch over te nemen op de lokale $TARGET. 0 = klaar om te pushen, $SAME = niets nieuws, iets anders = mislukt.
take_over() {
  local c at bad='' files='' want='' synced=1 commits=()
  git fetch --quiet origin "$TARGET"
  git checkout --quiet -B "$TARGET" "origin/$TARGET"
  read_target

  # kandidaten: commits van de werkbranch die niet in de geschiedenis van main zitten, oudste eerst
  while read -r c; do
    [ -n "$c" ] || continue
    at="$(taken_as "$c")"
    if [ -z "$at" ]; then commits+=("$c"); continue; fi
    git merge-base --is-ancestor "$at" "$SRC" || synced=0 # de branch kent haar eigen overgenomen werk op main nog niet
  done < <(git rev-list --reverse --no-merges "$SRC" --not "$TARGET")

  # de uitkomst als je de branch gewoon zou mergen (leeg = conflict, of te gevaarlijk, zie boven)
  if [ "$synced" = 1 ] && [ -n "$(git rev-list --merges "$SRC" --not "$TARGET")" ]; then
    want="$(git merge-tree --write-tree --no-messages "$TARGET" "$SRC" 2>/dev/null)" || want=''
  fi

  if [ "${#commits[@]}" -gt 0 ]; then echo "▶ ${#commits[@]} commit(s) overnemen op $TARGET:"; fi
  for c in "${commits[@]}"; do
    echo "  - $(title "$c")"
    git cherry-pick -x "$c" >/dev/null 2>&1 && continue
    if [ -z "$(git ls-files -u)" ] && git diff --cached --quiet; then
      echo "    (al aanwezig op $TARGET, overgeslagen)"
      git cherry-pick --skip >/dev/null 2>&1 || git cherry-pick --abort
      continue
    fi
    bad="$c"; files="$(git diff --name-only --diff-filter=U | paste -sd' ')"
    git cherry-pick --abort || true
    break
  done

  if [ -z "$bad" ]; then
    # alles overgenomen; ging er niets verloren dat enkel in een merge van de branch stond?
    if [ -n "$want" ] && [ "$want" != "$(git rev-parse "$TARGET^{tree}")" ] && hand_merged; then
      echo "▶ Een merge in de branch bevat ook eigen wijzigingen: de hele branch wordt gemerged."
    elif [ "$(git rev-parse "$TARGET")" = "$(git rev-parse "origin/$TARGET")" ]; then
      return "$SAME"
    else
      return 0
    fi
  elif [ -n "$want" ]; then
    echo "▶ $(title "$bad") botst met $TARGET ($files), maar de branch loste dat al op: de hele branch wordt gemerged."
  else
    echo "::error::Conflict bij het overnemen van $(title "$bad") op $TARGET, in: $files. Er is niets gewijzigd aan $TARGET. Vraag Claude om de branch bij te werken met '$TARGET' (git merge origin/$TARGET), het conflict op te lossen en opnieuw te pushen."
    git reset --quiet --hard "origin/$TARGET"
    return 1
  fi

  # "cherry picked from commit": zo weet het script (en deploy.yml) later dat deze commits al overgenomen zijn
  git reset --quiet --hard "origin/$TARGET"
  if [ "$want" = "$(git rev-parse "$TARGET^{tree}")" ]; then return "$SAME"; fi
  git reset --quiet --hard "$({
    if [ "${#commits[@]}" -gt 0 ]; then
      echo "Merge: $(git log -1 --format=%s "${commits[0]}")"
      echo
      echo "Branch $BRANCH gemerged: ze loste een conflict met $TARGET op."
      echo
      for c in "${commits[@]}"; do echo "- $(git log -1 --format=%s "$c") (cherry picked from commit $c)"; done
    else
      printf '%s\n\n%s\n' "Merge van $BRANCH" "(cherry picked from commit $SRC)"
    fi
  } | git commit-tree "$want" -p "$TARGET" -p "$SRC")"
}

main() {
  local try rc
  git config user.name >/dev/null || git config user.name "github-actions[bot]"
  git config user.email >/dev/null || git config user.email "41898282+github-actions[bot]@users.noreply.github.com"

  if ! git ls-remote --exit-code --heads origin "$TARGET" >/dev/null 2>&1; then
    echo "▶ '$TARGET' bestaat nog niet: wordt aangemaakt vanaf $SRC"
    git push origin "$SRC:refs/heads/$TARGET"
    echo "changed=true" >> "$OUT"
    return 0
  fi

  for try in $(seq "$TRIES"); do
    # in een subshell, niet met '||' of 'if': anders stopt take_over niet bij een fout (set -e werkt daar niet)
    set +e; (set -e; take_over); rc=$?; set -e
    if [ "$rc" = "$SAME" ]; then
      echo "✔ Niets nieuws: alles van deze branch staat al op $TARGET."
      echo "changed=false" >> "$OUT"
      return 0
    fi
    if [ "$rc" != 0 ]; then return 1; fi
    if git push origin "$TARGET" 2>push.err; then
      rm -f push.err
      echo "changed=true" >> "$OUT"
      echo "✔ $TARGET bijgewerkt."
      return 0
    fi
    cat push.err
    if grep -q "workflow" push.err; then
      echo "::error::GitHub weigert wijzigingen aan .github/workflows met het standaard-token. Voeg een geheim GH_PUSH_TOKEN toe (fine-grained token met Contents + Workflows: Read and write) of zet deze wijziging zelf op $TARGET."
      return 1
    fi
    if [ "$try" -lt "$TRIES" ]; then echo "▶ Pushen lukte niet (schoof $TARGET net op?): opnieuw, poging $((try + 1)) van $TRIES."; sleep "${PROMOTE_WAIT:-3}"; fi
  done
  echo "::error::Pushen naar $TARGET lukte niet na $TRIES pogingen. Er is niets gewijzigd aan $TARGET."
  return 1
}

# (in een functie en met exit: het script zelf verandert tijdens het uitchecken van main)
main; exit
