# HackQuest submission draft — BNB Privacy Hackathon, AnomaPay track

**Project name:** KasRahasia

**Track:** AnomaPay — Onchain Privacy Made Easy

**One-liner:** Private community treasury (iuran/kas komunitas) settled
with AnomaPay shielded transfers on BNB Smart Chain — everyone sees the
total, nobody sees who gave what.

## Description

Community dues, neighborhood funds, religious collections and alumni pools
still run on public spreadsheets and public wallets: every name and amount
visible forever. People give less when their income is on display, and
treasurers get accused either way.

KasRahasia gives a community pool aggregate transparency with individual
privacy. The organizer publishes a goal and their AnomaPay Pay Address.
Contributors pay that Pay Address inside AnomaPay — a shielded transfer on
BNB Smart Chain hiding sender, receiver and amount on-chain. The public
dashboard shows only goal, total collected, percent and contributor count.
Each contributor gets a one-time receipt code; the pool stores only a
SHA-256 commitment of (pool, amount, receipt code), so anyone can prove
"I gave X" without revealing who they are, and stored data can never be
reversed into identities. The organizer exports an amounts-only CSV for
bookkeeping. No custody, no wallets, no private keys ever touch the app.

Tech: zero-dependency Node.js core (exact BigInt amount math, node:test
unit tests), web dashboard + JSON API, Anoma App SDK
(@anomaorg/anoma-app-sdk) for Pay Address generation/validation in the
browser build. Settlement completes through AnomaPay; full in-app shielded
settlement needs Heliax backend/indexer credentials, documented honestly
in the README.

## Submission checklist (HackQuest requires all four links)

- [ ] Project codebase: public GitHub repo (upload this folder)
- [ ] App website: deploy dashboard (e.g. GitHub Pages static demo or a
      small Node host) and paste URL
- [x] X post introducing the product: https://x.com/hackbosio/status/2134300502305485017
      (posted 2026-12-19, relayed by hack on the coordination board)
- [x] Video pitch: `files/demo-kasrahasia-anomapay.mp4` (~90s, slides + real
      CLI output) — upload on HackQuest submission

## Video pitch script (~2 minutes)

1. (0:00) Problem: a public spreadsheet of names + amounts for community dues.
2. (0:25) Create a pool: goal 500 USDT + organizer AnomaPay Pay Address.
3. (0:50) Contribute: payment intent hands settlement to AnomaPay shielded transfer.
4. (1:15) Public dashboard moves in aggregate only; receipt code verifies a contribution.
5. (1:40) Privacy model table + roadmap (indexer confirmation, recurring dues, Telegram mini-app).
