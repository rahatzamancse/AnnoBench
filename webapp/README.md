# AnnoBench web app

The SvelteKit frontend for AnnoBench. It provides dataset exploration, benchmark configuration, live run monitoring, manual and VLM judging, result analysis, and ReVISit import/export.

## Development

Requires Node.js 22+ and the pnpm version declared in `package.json`.

```bash
pnpm install --frozen-lockfile
pnpm dev
```

The development server uses `http://localhost:8000` for the API. Override it when needed:

```bash
VITE_API_BASE=https://bench.example.com/api pnpm dev
```

## Checks

```bash
pnpm check
pnpm lint
pnpm build
```

The production build uses `@sveltejs/adapter-node` and is written to `build/`.
