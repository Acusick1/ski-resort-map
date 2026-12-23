#!/usr/bin/env bash
# Writes the OSM glacier outlines to data/openskimap/glaciers.geojson, and a gzipped copy to
# data/glaciers.geojson.gz for the deploy to publish. Run from the repo root.
# Overpass is often overloaded and asks automated users to go easy on it, so pushes reuse the
# published copy.
#
# PUBLISHED_URL  the copy published by the last successful deploy
# REFRESH        "true" to prefer Overpass over the published copy
# OVERPASS_URL   overrides the Overpass endpoint
set -euo pipefail

: "${PUBLISHED_URL:?}"
REFRESH=${REFRESH:-false}
OVERPASS_URL=${OVERPASS_URL:-https://overpass-api.de/api/interpreter}
USER_AGENT="ski-resort-map-pipeline (+https://github.com/Acusick1/ski-resort-map)"
# A change to this query takes effect at the next monthly deploy, or when you run the Deploy
# workflow on main by hand.
QUERY='[out:json][timeout:300][bbox:34,-25,72,45];(way["natural"="glacier"];relation["natural"="glacier"];);out geom;'

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

# Both functions run as conditions, where `set -e` is off, so every command is chained with &&.
# They leave outlines.geojson and outlines.geojson.gz in $work only when every check passes.

fetch_overpass() {
  # curl retries Overpass's transient 429/5xx responses. Overpass answers HTTP 200 with a remark
  # when it times out or runs out of memory.
  curl --fail --silent --show-error --retry 5 --retry-delay 30 --retry-connrefused \
    --connect-timeout 30 --max-time 600 --retry-max-time 900 --user-agent "$USER_AGENT" \
    --data-urlencode "data=$QUERY" --output "$work/overpass.json" "$OVERPASS_URL" &&
    jq -e '(has("remark") | not) and (.elements | length > 0)' "$work/overpass.json" > /dev/null &&
    npx --yes osmtogeojson@3.0.0-beta.5 "$work/overpass.json" > "$work/converted.geojson" &&
    jq -c --arg date "$(jq -r '.osm3s.timestamp_osm_base' "$work/overpass.json")" \
      '. + {osm_date: $date}' "$work/converted.geojson" > "$work/fresh.geojson" &&
    gzip -9 -c "$work/fresh.geojson" > "$work/fresh.geojson.gz" &&
    mv "$work/fresh.geojson" "$work/outlines.geojson" &&
    mv "$work/fresh.geojson.gz" "$work/outlines.geojson.gz"
}

fetch_published() {
  curl --fail --silent --show-error --location --retry 3 --connect-timeout 30 --max-time 300 \
    --output "$work/published.gz" "$PUBLISHED_URL" &&
    gunzip -c "$work/published.gz" > "$work/published.geojson" &&
    jq -e '.features | length > 0' "$work/published.geojson" > /dev/null &&
    mv "$work/published.geojson" "$work/outlines.geojson" &&
    mv "$work/published.gz" "$work/outlines.geojson.gz"
}

osm_date() {
  jq -r '.osm_date' "$work/outlines.geojson"
}

use_published_first() {
  [ "$REFRESH" != true ] || return 1
  fetch_published && return
  echo "::warning::No usable glacier outlines at $PUBLISHED_URL; downloading them from Overpass"
  return 1
}

if use_published_first; then
  echo "Using the published glacier outlines, OSM data from $(osm_date)"
elif fetch_overpass; then
  echo "Downloaded glacier outlines from Overpass, OSM data from $(osm_date)"
elif fetch_published; then
  echo "::warning::Overpass download failed; using the published glacier outlines, OSM data from $(osm_date)"
else
  echo "::error::No glacier outlines: the Overpass download failed and there is no usable copy at $PUBLISHED_URL"
  exit 1
fi

mkdir -p data/openskimap
mv "$work/outlines.geojson" data/openskimap/glaciers.geojson
mv "$work/outlines.geojson.gz" data/glaciers.geojson.gz
