# MAXX Server

A NestJS GraphQL API server using Prisma and PostgreSQL.

## Requirements

- Node.js and npm
- A PostgreSQL database

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create your local environment file from the example:

   ```powershell
   Copy-Item .env.example .env
   ```

3. Update `.env` with your database URLs and strong application credentials. Keep `.env` local; do not commit it.

4. Generate the Prisma client and sync the database schema:

   ```bash
   npm run db:generate
   npm run db:push
   ```

5. Start the development server:

   ```bash
   npm run start:dev
   ```

The GraphQL endpoint and Playground are available at `http://localhost:4000/graphql` by default. Set `PORT` in `.env` to change the port.

## Useful commands

- `npm run build` — build the server
- `npm run start` — start the server
- `npm run start:dev` — start with watch mode
- `npm run start:prod` — run the production build
- `npm run db:generate` — generate the Prisma client
- `npm run db:push` — sync the Prisma schema to the configured database
- `npm run db:seed` — seed the database

## Initial Git setup

The root `.gitignore` excludes local secrets and generated or installed files. After reviewing the files to commit, run:

```bash
git add README.md
git add .
git commit -m "first commit"
git branch -M main
git remote add origin https://github.com/MaxxMedia/maxx-server.git
git push -u origin main
```
