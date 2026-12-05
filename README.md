# Inventory

The HotWax Commerce Inventory app brings inventory lookup and reports, cycle counts, and transfers into one AccxUI app.

## Run locally

From the [AccxUI workspace](https://github.com/hotwax/accxui), clone Inventory alongside the other apps and configure your development OMS.

```sh
git clone https://github.com/hotwax/inventory.git apps/inventory
cp apps/inventory/.env.example apps/inventory/.env
pnpm install
pnpm --filter inventory dev
```

Open [Inventory on localhost](http://localhost:5175).

## Checks

Run `pnpm --filter inventory typecheck`, `pnpm --filter inventory test:unit`, and `pnpm --filter inventory build`. The build runs the shared AccxUI ESLint rules and verifies the database sync wiring. For desktop alignment, phone overflow, and facility selection, see the [browser tests](tests/e2e/README.md).

With Transfers, Inventory Count, and Order Routing also checked out under `apps/`, run `pnpm --filter inventory test:parity` to compare the migrated page structures with their source apps.
