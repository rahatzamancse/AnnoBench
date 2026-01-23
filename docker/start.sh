#!/bin/bash
set -e

# Create log directory for supervisor
mkdir -p /var/log/supervisor

# Create results directory if it doesn't exist
mkdir -p /app/results

# Ensure proper permissions
chown -R www-data:www-data /var/log/nginx 2>/dev/null || true

echo "Starting AnnoBench..."
echo "  - nginx (reverse proxy) on port 3000"
echo "  - FastAPI backend on port 8000 (internal)"
echo "  - SvelteKit frontend on port 3001 (internal)"

# Start supervisord
exec /usr/bin/supervisord -c /etc/supervisor/conf.d/supervisord.conf
