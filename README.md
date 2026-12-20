# KasRahasia

**Private community treasury on AnomaPay (BNB Smart Chain).**
Everyone sees the total. Nobody sees who gave what.

Built for the BNB Chain Privacy Hackathon — AnomaPay track
"Onchain Privacy Made Easy" (deadline 15 January 2027, 23:59 UTC).

## The problem

Community dues (*iuran*), neighborhood funds (*kas RT*), mosque/church
collections, alumni funds, creator-community pools: today the treasurer
publishes a spreadsheet with every name and amount, or uses a public wallet
where every contribution is visible forever. People give less when their
income is on display, and treasurers get accused either way.

## How KasRahasia works

1. The organizer creates a pool with a goal (e.g. 500 USDT) and their
   **AnomaPay Pay Address**.
2. Contributors pay that Pay Address inside **AnomaPay** — a shielded
   transfer on BNB Smart Chain that hides sender, receiver and amount
   on-chain.
3. The public dashboard shows only the aggregate: goal, total collected,
   percent, contributor count. Individual amounts never appear.
4. Each contributor receives a one-time **receipt code**. The pool stores
   only `sha256(poolId | amount | receiptCode)`, so a contributor can later
   prove "I gave X" to the organizer without revealing who they are, and
   the stored data cannot be reversed into identities.
5. The organizer gets an amounts-only report / CSV for bookkeeping —
   still no names, no wallets.

KasRahasia never custodies funds and never touches a private key or seed
phrase. Settlement is AnomaPay's shielded transfer; KasRahasia is the
coordination, aggregate-transparency and receipt layer on top.

## Run it

```bash
npm test          # unit tests (node:test, zero core dependencies)
npm run demo      # CLI demo with sample data
npm start         # dashboard + API at http://localhost:8787 (pools persist to data/pools.json)
```

Node.js >= 18 for the core. The Anoma App SDK
(`@anomaorg/anoma-app-sdk`, Node >= 22) is used in the browser build to
generate/validate Pay Addresses (`createUserKeyring`,
`encodePayAddress`, `isValidPayAddress` — see
https://docs.anoma.net/getting-started).

## API

- `GET /api/pools` — public aggregate stats for all pools
- `POST /api/pools` — create a pool `{name, goal, token, payAddress, deadline?}` (ISO deadline; contributions close after it)
- `POST /api/pools/:id/contribute` — `{amount}` → receipt code + AnomaPay payment intent
- `POST /api/pools/:id/verify` — `{receiptCode, amount}` → `{valid, status, amount}` (status: pledged/confirmed/rejected)
- `POST /api/pools/:id/intent` — AnomaPay payment intent for an amount

Organizer-only (set `KASRAHASIA_ADMIN_TOKEN`, send it as the
`x-admin-token` header; without the env var these return 503 so a public
demo can never let strangers confirm contributions):

- `POST /api/pools/:id/confirm` — `{contributionId}` marks a pledged
  contribution confirmed, so it starts counting toward the public total
- `POST /api/pools/:id/reject` — `{contributionId}` rejects a pledged
  contribution that never arrived (spam/abandoned pledge); it can then
  never be confirmed and its receipt stops verifying. A confirmed
  contribution cannot be rejected — the public total is never rewritten.
- `POST /api/pools/:id/close` — close the pool to new contributions
- `POST /api/pools/:id/expense` — `{amount, category?, note?}` records a treasurer outflow; public stats then show aggregate `spent`, `balance` and `expenseCount` (never who received it), and an expense can never exceed confirmed funds minus prior spending, so the public balance cannot go negative. Pledged money cannot fund expenses.
- `GET /api/pools/:id/report` — amounts-only bookkeeping report (no identities)
- `GET /api/pools/:id/report.csv` — same report as CSV

Pools persist across restarts in `data/pools.json` (atomic write;
`KASRAHASIA_DATA` overrides the path, empty string = in-memory only).
The stored file holds amounts and hash commitments only.

## Privacy model

| Data | Who sees it |
| --- | --- |
| Pool goal, total, contributor count, aggregate spent + balance | Public |
| Sender / receiver / amount on-chain | Hidden by AnomaPay shielded transfer |
| Individual contribution amounts | Organizer only (bookkeeping report) |
| Contributor identity / wallet | Nobody — never collected or stored |
| Receipt code | Contributor only; pool stores its hash commitment |

## Honest limitations

- This prototype implements the coordination/receipt layer and the
  AnomaPay handoff intent. Full in-app shielded settlement requires
  AnomaPay backend/indexer credentials from Heliax (per the SDK docs:
  "Access to Anoma Pay backend, indexer, and Envio endpoints — contact
  Heliax for credentials"), so settlement currently completes inside the
  AnomaPay app by paying the organizer's Pay Address.
- Contribution confirmation is organizer-marked in this prototype;
  production would confirm against the AnomaPay indexer.
- Demo data is synthetic and labelled as such.

## Roadmap

- Indexer-confirmed contributions (no manual confirmation)
- Recurring monthly dues with private reminders
- Multi-pool treasurer dashboard and aggregate audit export
- Telegram mini-app for community groups
