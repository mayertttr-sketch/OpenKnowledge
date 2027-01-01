#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
umask 077
set -C
db=$(openssl rand -hex 24)
jwt=$(openssl rand -hex 48)
admin=$(openssl rand -hex 18)
while IFS= read -r line; do
  case "$line" in
    POSTGRES_PASSWORD=) line="POSTGRES_PASSWORD=$db" ;;
    JWT_SECRET=) line="JWT_SECRET=$jwt" ;;
    ADMIN_PASSWORD=) line="ADMIN_PASSWORD=$admin" ;;
  esac
  printf '%s\n' "$line"
done < .env.example > .env || exit 1
echo 'Created .env. Read ADMIN_EMAIL and ADMIN_PASSWORD there before signing in.'
