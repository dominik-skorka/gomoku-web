#!/usr/bin/env bash
# Checks a built image: it does not run as root, becomes healthy without any
# rights, serves the page with its configuration and texts, and names the commit
# it was built from.
#
#   tools/check_image.sh IMAGE REVISION
set -euo pipefail

usage="usage: tools/check_image.sh IMAGE REVISION"
image=${1:?$usage} revision=${2:?$usage}

# As strict as a host may be.
container=$(docker run --detach --read-only --cap-drop ALL --security-opt no-new-privileges \
  --publish 127.0.0.1::8080 "$image")
trap 'docker rm --force "$container" >/dev/null' EXIT

user=$(docker exec "$container" id -u)
if [ "$user" = 0 ]; then
  echo "FAILED: the container runs as root" >&2
  exit 1
fi
echo "ok    not root"

health=starting
for _ in $(seq 40); do
  health=$(docker inspect --format '{{.State.Health.Status}}' "$container")
  [ "$health" = starting ] || break
  sleep 1
done
if [ "$health" != healthy ]; then
  echo "FAILED: health is $health" >&2
  docker logs "$container" >&2
  exit 1
fi
echo "ok    healthy"

address=$(docker port "$container" 8080/tcp)
# expect PATH TEXT: the reply for PATH contains TEXT.
expect() {
  local reply
  reply=$(curl --silent --show-error --fail --max-time 5 "http://$address$1")
  if [[ $reply != *"$2"* ]]; then
    echo "FAILED: $1 does not contain $2" >&2
    exit 1
  fi
  echo "ok    $1"
}
# The whole reply: without its handler the page would answer here too.
[ "$(curl --silent --show-error --fail --max-time 5 "http://$address/healthz")" = ok ] ||
  { echo "FAILED: /healthz does not answer ok" >&2; exit 1; }
echo "ok    /healthz"
expect / '<div id="root">'
expect /config/config.json '"apis"'
expect /config/levels-v1.json '"levels"'
expect /locales/pl.json '"levels"'
# The page shows the first 12 digits of the commit.
expect /version.json "\"revision\": \"${revision:0:12}\""
# It also names the script that the page loads: an open page finds a newer build by it.
page=$(curl --silent --show-error --fail --max-time 5 "http://$address/")
entry=$(sed -n 's/.*"entry": "\([^"]*\)".*/\1/p' <<<"$(curl --silent --show-error --fail --max-time 5 "http://$address/version.json")")
if [ -z "$entry" ] || [[ $page != *"src=\"$entry\""* ]]; then
  echo "FAILED: the page does not load the entry of /version.json: '$entry'" >&2
  exit 1
fi
echo "ok    entry $entry"
# The icon on the home screen of an iPhone.  A missing file is answered with the page.
icon=$(sed -n 's/.*rel="apple-touch-icon" href="\([^"]*\)".*/\1/p' <<<"$page")
type=$(curl --silent --show-error --fail --max-time 5 --output /dev/null --write-out '%{content_type}' "http://$address$icon")
if [ -z "$icon" ] || [ "$type" != image/png ]; then
  echo "FAILED: the page has no apple-touch-icon that is a PNG: '$icon', $type" >&2
  exit 1
fi
echo "ok    $icon"
