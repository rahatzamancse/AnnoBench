#!/bin/bash
set -e

# Create log directory for supervisor
mkdir -p /var/log/supervisor

# Create results directory if it doesn't exist
mkdir -p /app/results

# When HOST_UID/HOST_GID are set (e.g. docker run -e HOST_UID=$(id -u) -e HOST_GID=$(id -g)),
# create a runner user with that UID/GID and chown results so the backend writes files the host user can use.
BACKEND_USER=root
if [ -n "${HOST_UID}" ] && [ -n "${HOST_GID}" ]; then
  if getent group "${HOST_GID}" >/dev/null 2>&1; then
    RUNNER_GROUP=$(getent group "${HOST_GID}" | cut -d: -f1)
  else
    RUNNER_GROUP=runner
    groupadd -o -g "${HOST_GID}" "${RUNNER_GROUP}" 2>/dev/null || true
  fi
  if getent passwd "${HOST_UID}" >/dev/null 2>&1; then
    BACKEND_USER=$(getent passwd "${HOST_UID}" | cut -d: -f1)
  else
    BACKEND_USER=runner
    useradd -o -u "${HOST_UID}" -g "${RUNNER_GROUP}" -M -s /usr/sbin/nologin "${BACKEND_USER}" 2>/dev/null || true
  fi
  chown -R "${BACKEND_USER}:${RUNNER_GROUP}" /app/results
fi

# Generate supervisord config with the backend user
sed "s/__BACKEND_USER__/${BACKEND_USER}/g" /etc/supervisor/conf.d/supervisord.conf > /etc/supervisor/conf.d/supervisord.conf.run
mv /etc/supervisor/conf.d/supervisord.conf.run /etc/supervisor/conf.d/supervisord.conf

# Ensure proper permissions for nginx
chown -R www-data:www-data /var/log/nginx 2>/dev/null || true

echo "Starting AnnoBench..."
echo "  - nginx (reverse proxy) on port 3000"
echo "  - FastAPI backend on port 8000 (internal, running as ${BACKEND_USER})"
echo "  - SvelteKit frontend on port 3001 (internal)"

# Start supervisord
exec /usr/bin/supervisord -c /etc/supervisor/conf.d/supervisord.conf
