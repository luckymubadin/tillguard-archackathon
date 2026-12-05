# TillGuard

A USDC spending-control vault for small businesses on Arc Testnet. Owners fund a vault, set a daily spending limit that is enforced by a smart contract, optionally add staff who can spend within the same limit, and review every payment in a transaction history.

Built with [Arc Studio](https://studio.arc.io)

## Features

- Connect a wallet and see your USDC balance on Arc Testnet.
- Create your own vault and set a daily limit. Only the owner can change it.
- Live tracker: daily limit, spent today, remaining, progress bar, and a countdown to the next local-midnight reset.
- Payments above the remaining allowance are refused by the contract.
- Add funds, add or remove staff, and share a staff link.
- Transaction history grouped by day. Confirmed payments are read from the chain; rejected attempts are stored in the browser only.

## Tech stack

React, Vite, TypeScript, Tailwind CSS, wagmi, viem, ConnectKit. Contracts in Solidity (Foundry) under `contracts/`.

## Development

Prerequisites: [Bun](https://bun.sh) and [Foundry](https://getfoundry.sh).

```bash
bun install
bun run dev
```

Other scripts: `bun run check` (lint and typecheck), `bun run contracts:build`, `bun run contracts:test`.

### Environment variables

- `VITE_TILLGUARD_FACTORY`: address of the deployed vault factory on Arc Testnet.
- `VITE_TILLGUARD_DEPLOY_BLOCK`: block the factory was deployed at (history scans start here).
- `RPC_PROXY_BASE_URL`, `RPC_PROXY_TOKEN`, `RPC_PROXY_CHAINS`: optional outside Arc Studio. Not used by this app.

## Testnet only

TillGuard runs on Arc Testnet with test USDC. Get test funds from https://faucet.circle.com.
