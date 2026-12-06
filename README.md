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

For the Inventory Reports and Transfer Dashboard data sources, installation, and metric definitions, see [Inventory reporting on Moqui](oms/README.md).

The Variances page reads the [recorded variances DataDocument](oms/InvReportRecordedVariances.xml). Its `adjustmentPartyId` field identifies the user on adjustments whose variance line has no login.

## Checks

Run `pnpm --filter inventory typecheck`, `pnpm --filter inventory test:unit`, and `pnpm --filter inventory build`. The build runs the shared AccxUI ESLint rules and verifies the database sync wiring. For desktop alignment, phone overflow, and facility selection, see the [browser tests](tests/e2e/README.md).
