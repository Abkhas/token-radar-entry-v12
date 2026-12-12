# Token Radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/Abkhas/token-radar-entry-v12/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard)
[![reward](https://make.fun/badge/token-radar-01/Abkhas/token-radar-entry-v12/reward.svg)](https://make.fun/bounty/token-radar-01)

A token launch radar: every pre-token protocol in the sealed snapshot, ranked by the value its TVL could
support times the odds a token exists, with the farm plan priced for each one. One static page, no network
calls, and every figure on it re-derived in the browser from the digits the build shipped.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input token-radar-01-kit/input/snapshot.json
```

`main.ts` reads the snapshot, fits the cap curve and the odds stage, ranks the board, prices the farm plans
and writes `out/board.json`, `out/dashboard/`, `out/screenshots/` and `out/dossier.json`.

## The dashboard

Open `out/dashboard/index.html` directly from disk. The board lists every ranked protocol with its implied
value, measured band and farm verdict; each row opens in place; the detail view shows the arithmetic, the
contribution itemisation, the peer panel, the closest marginals and the eight farm steps priced at your cap.

## Layout

- `main.ts` - the build: snapshot in, board and dossier out.
- `lib/` - the cap curve, the odds stage, the value bands, the held-out apparatus, the farming model.
- `dashboard/` - `index.html`, `app.css`, `app.js` and the generated `data.js`.
- `vendor/makefun-board.ts` - the kit's dossier writer, byte for byte.
