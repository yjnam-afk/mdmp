#!/bin/sh
set -eu
case "${MDMP_PUBLIC_HOST:-}" in
  ''|*[!A-Za-z0-9.-]*) echo 'Invalid MDMP_PUBLIC_HOST' >&2; exit 1 ;;
esac
envsubst '${MDMP_PUBLIC_HOST}' < /etc/mdmp/nginx.conf.template > /tmp/nginx.conf
exec nginx -c /tmp/nginx.conf -g 'daemon off;'
