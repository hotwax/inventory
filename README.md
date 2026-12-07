# Inventory

The HotWax Commerce Inventory app brings inventory lookup and reports, cycle counts, and transfers into one AccxUI app.

## Run locally

For [Inventory PR #1](https://github.com/hotwax/inventory/pull/1), start in a fresh [AccxUI workspace](https://github.com/hotwax/accxui). Use the shared components and lockfile from [AccxUI PR #310](https://github.com/hotwax/accxui/pull/310) and install with pnpm 10.

```sh
git clone --branch feat/unified-inventory https://github.com/hotwax/inventory.git apps/inventory
git fetch origin pull/310/head
git switch --detach FETCH_HEAD
cp apps/inventory/.env.example apps/inventory/.env
pnpm install --frozen-lockfile
pnpm --filter inventory dev
```

Open [Inventory on localhost](http://localhost:5175).

For the Inventory Reports and Transfer Dashboard data sources, installation, and metric definitions, see [Inventory reporting on Moqui](oms/README.md).

The Variances page reads the [recorded variances DataDocument](oms/InvReportRecordedVariances.xml). Its `adjustmentPartyId` field identifies the user on adjustments whose variance line has no login.

## Checks

Run `pnpm --filter inventory typecheck`, `pnpm --filter inventory test:unit`, and `pnpm --filter inventory build`. The build runs the shared AccxUI ESLint rules and verifies the database sync wiring. For desktop alignment, phone overflow, and facility selection, see the [browser tests](tests/e2e/README.md).
