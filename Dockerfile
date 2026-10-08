# Multi-stage Dockerfile for AnnoBench
# Single container with nginx (reverse proxy), SvelteKit (frontend), FastAPI (backend)

# =============================================================================
# Stage 1: Build SvelteKit frontend
# =============================================================================
FROM node:22-slim AS frontend-builder

ARG PNPM_VERSION=12.6.0

WORKDIR /app/webapp

# Install pnpm
RUN corepack enable && corepack prepare "pnpm@${PNPM_VERSION}" --activate

# Copy package files first for better caching
COPY webapp/package.json webapp/pnpm-lock.yaml webapp/pnpm-workspace.yaml ./

# Install dependencies
RUN pnpm install --frozen-lockfile

# Copy source files
COPY webapp/ ./

# Build the SvelteKit app
RUN pnpm build

# =============================================================================
# Stage 2: Final image with Python, Node.js, nginx, supervisord
# =============================================================================
FROM python:3.12-slim

ARG UV_VERSION=0.12.18

# Set environment variables
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    UV_SYSTEM_PYTHON=1 \
    NODE_ENV=production \
    PORT=3001

WORKDIR /app

# Install system dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    # nginx and supervisor
    nginx \
    supervisor \
    # Node.js (for SvelteKit server)
    curl \
    # Cairo dependencies (for cairosvg)
    libcairo2 \
    libpango-1.0-0 \
    libpangocairo-1.0-0 \
    libgdk-pixbuf-2.0-0 \
    shared-mime-info \
    # Playwright dependencies
    libnss3 \
    libnspr4 \
    libatk1.0-0 \
    libatk-bridge2.0-0 \
    libcups2 \
    libdrm2 \
    libdbus-1-3 \
    libxkbcommon0 \
    libatspi2.0-0 \
    libxcomposite1 \
    libxdamage1 \
    libxfixes3 \
    libxrandr2 \
    libgbm1 \
    libasound2 \
    # Cleanup
    && rm -rf /var/lib/apt/lists/*

# Install Node.js 22
RUN curl -fsSL https://deb.nodesource.com/setup_22.x | bash - \
    && apt-get install -y nodejs \
    && rm -rf /var/lib/apt/lists/*

# Install uv for Python package management
RUN pip install --no-cache-dir "uv==${UV_VERSION}"

# Copy Python project files and source code
COPY pyproject.toml uv.lock README.md ./
COPY annobench/ ./annobench/

# Install the exact production dependency set from the lockfile.
ENV UV_PROJECT_ENVIRONMENT=/opt/annobench-venv
RUN uv sync --frozen --no-dev --no-editable --no-cache
ENV PATH="/opt/annobench-venv/bin:${PATH}"

# Install Playwright browsers outside /root so the non-root backend user can launch them
ENV PLAYWRIGHT_BROWSERS_PATH=/opt/ms-playwright
RUN python -m playwright install chromium

# Copy remaining application code
COPY api.py ./
COPY datasets/ ./datasets/

# Copy built frontend from builder stage (including node_modules for runtime deps)
COPY --from=frontend-builder /app/webapp/build ./webapp/build
COPY --from=frontend-builder /app/webapp/package.json ./webapp/
COPY --from=frontend-builder /app/webapp/node_modules ./webapp/node_modules

# Copy docker configuration files
COPY docker/nginx.conf /etc/nginx/nginx.conf
COPY docker/supervisord.conf /etc/supervisor/conf.d/supervisord.conf
COPY docker/start.sh /start.sh
RUN chmod +x /start.sh

# Create results directory (when mounted, pass HOST_UID/HOST_GID so backend writes as host user)
RUN mkdir -p /app/results

# Remove default nginx site
RUN rm -f /etc/nginx/sites-enabled/default

# Expose only the nginx port
EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3 \
    CMD curl -f http://localhost:3000/ && curl -f http://localhost:3000/api/health || exit 1

# Start supervisord
CMD ["/start.sh"]
