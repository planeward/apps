#!/usr/bin/env bash
# Runs the current app's drizzle migrations against its private Postgres,
# through the Cloudflare Tunnel. Workers Builds can't reach the database
# directly, so the deploy command is:
#
#   bash ../../scripts/migrate-through-tunnel.sh && pnpm cf:deploy
#
# Run from the app's folder (Workers Builds' root directory, e.g. apps/threads).
# Build variables it needs:
#   DB_TUNNEL_HOSTNAME       the tunnel route, e.g. threads-db.planeward.com
#   DATABASE_URL             postgres://<user>:<password>@localhost:<port>/<db>?sslmode=require
#                            (the port is where this script opens the tunnel)
#   CF_ACCESS_CLIENT_ID      an Access service token allowed on that hostname
#   CF_ACCESS_CLIENT_SECRET
set -euo pipefail

: "${DB_TUNNEL_HOSTNAME:?Set DB_TUNNEL_HOSTNAME (e.g. threads-db.planeward.com)}"
: "${DATABASE_URL:?Set DATABASE_URL to postgres://...@localhost:<port>/...}"
: "${CF_ACCESS_CLIENT_ID:?Set CF_ACCESS_CLIENT_ID (Access service token)}"
: "${CF_ACCESS_CLIENT_SECRET:?Set CF_ACCESS_CLIENT_SECRET (Access service token)}"

CLOUDFLARED_VERSION="2026.3.0"

# Ask Access first, so a refused token fails here with a clear message rather
# than as a "websocket: bad handshake" in the middle of the migration.
access_status="$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 \
	-H "CF-Access-Client-Id: ${CF_ACCESS_CLIENT_ID}" \
	-H "CF-Access-Client-Secret: ${CF_ACCESS_CLIENT_SECRET}" \
	"https://${DB_TUNNEL_HOSTNAME}/" || true)"
case "$access_status" in
	302 | 401 | 403)
		echo "Cloudflare Access refused the service token for ${DB_TUNNEL_HOSTNAME} (HTTP ${access_status})." >&2
		echo "Check the Access application for that hostname has a Service Auth policy that includes this token," >&2
		echo "and that CF_ACCESS_CLIENT_ID is the full ID ending in .access." >&2
		exit 1
		;;
esac

port="$(node -e 'const u = new URL(process.env.DATABASE_URL); console.log(u.port || 5432)')"
host="$(node -e 'console.log(new URL(process.env.DATABASE_URL).hostname)')"
if [ "$host" != "localhost" ] && [ "$host" != "127.0.0.1" ]; then
	echo "DATABASE_URL must point at localhost (the tunnel), not $host" >&2
	exit 1
fi

cloudflared="$(command -v cloudflared || true)"
if [ -z "$cloudflared" ]; then
	case "$(uname -m)" in
		x86_64 | amd64) arch="amd64" ;;
		aarch64 | arm64) arch="arm64" ;;
		*) echo "Unsupported architecture: $(uname -m)" >&2; exit 1 ;;
	esac
	cloudflared="$(mktemp -d)/cloudflared"
	curl -fsSL -o "$cloudflared" \
		"https://github.com/cloudflare/cloudflared/releases/download/${CLOUDFLARED_VERSION}/cloudflared-linux-${arch}"
	chmod +x "$cloudflared"
fi

"$cloudflared" access tcp \
	--hostname "$DB_TUNNEL_HOSTNAME" \
	--url "127.0.0.1:${port}" \
	--service-token-id "$CF_ACCESS_CLIENT_ID" \
	--service-token-secret "$CF_ACCESS_CLIENT_SECRET" \
	--loglevel warn &
tunnel_pid=$!
trap 'kill "$tunnel_pid" 2>/dev/null || true' EXIT

for _ in $(seq 1 30); do
	if (exec 3<>"/dev/tcp/127.0.0.1/${port}") 2>/dev/null; then
		break
	fi
	if ! kill -0 "$tunnel_pid" 2>/dev/null; then
		echo "cloudflared exited before the tunnel opened" >&2
		exit 1
	fi
	sleep 1
done

echo "Migrating through ${DB_TUNNEL_HOSTNAME} (localhost:${port})"
pnpm db:migrate
