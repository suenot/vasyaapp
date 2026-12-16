#!/usr/bin/env bash
# API speed probe for vasya-server: chat list (cache and live) and message pages.
# Usage: VASYA_TOKEN=... scripts/perf/api-probe.sh <api_url> <account_id> [chats]
# Prints timings and counts only, never message content or the token.
set -euo pipefail
API=${1:?api url}; ACC=${2:?account id}; N=${3:-5}
B="$API/api/v1/accounts/$ACC"
H="Authorization: Bearer ${VASYA_TOKEN:?set VASYA_TOKEN}"
F=$(mktemp); trap 'rm -f "$F"' EXIT
t() { curl -s -o "$F" -w '%{time_total}' -H "$H" "$@"; }
count() { python3 -c "import json,sys;d=json.load(open(sys.argv[1]));print(len(d) if isinstance(d,list) else 'err')" "$F"; }
echo "chats(cache)  $(t "$B/chats")s n=$(count)"
IDS=$(python3 -c "import json,sys;print(' '.join(str(c['id']) for c in json.load(open(sys.argv[1]))[:int(sys.argv[2])]))" "$F" "$N")
echo "chats(cache2) $(t "$B/chats")s"
echo "chats(live)   $(t "$B/chats?source=live")s n=$(count)"
for id in $IDS; do echo "messages      $(t "$B/chats/$id/messages?limit=50")s n=$(count)"; done
for id in $IDS; do echo "messages(2)   $(t "$B/chats/$id/messages?limit=50")s"; done
