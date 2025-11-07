# Collaborative Editor

## Stack
- Client: React, TipTap, Vite, TypeScript
- Server: Express, ProseMirror, TypeScript
- Tooling: Vitest, ESLint, Prettier, Docker

## Quick Start
Run `docker-compose up --build` to serve both UI and API on `http://localhost:4000`.

Or develop with npm scripts:
```bash
npm install --prefix client
npm install --prefix server
npm run dev --prefix server
npm run dev --prefix client
```
Client dev server: `http://localhost:3000`
API dev server: `http://localhost:4000`

## Build & Deploy
```bash
npm run build --prefix client
npm run build --prefix server
npm start --prefix server
```

## Testing
```bash
npm test --prefix client
npm test --prefix server
```
