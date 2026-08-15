# Ifeoma Transit Tip Jar (Next.js + Solidity)

On-chain tip jar for Sepolia with a live supporter wall populated from decoded `TipSent` event logs.

## Deployed contract

- Network: **Ethereum Sepolia**
- Contract address: **`<REPLACE_AFTER_DEPLOY>`**
- Deployment block: **`<REPLACE_AFTER_DEPLOY>`**

> After deploying, replace both values above and copy them to `.env.local`.

## Tech stack

- **Contract:** Hardhat + Solidity 0.8.24
- **Frontend:** Next.js App Router + ethers v6
- **Data source for wall:** `queryFilter` + `TipSent` event subscription only

## Contract behavior

Contract file: `contracts/TransitTipJar.sol`

- `sendTip(string note)` accepts ETH tips and enforces `MAX_NOTE_LENGTH` on-chain.
- Records each tip with `msg.sender`, `msg.value`, note, and timestamp.
- Emits `TipSent(address supporter, uint256 amount, string note, uint256 timestamp)`.
- `withdraw()` is owner-only and protected by `nonReentrant`.
- Withdraw updates `totalWithdrawn` before external transfer.

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy environment template:
   ```bash
   Copy-Item .env.example .env.local
   ```
3. Fill values in `.env.local`:
   - `QUICKNODE_RPC_URL`
   - `DEPLOYER_PRIVATE_KEY`
   - `NEXT_PUBLIC_TIPJAR_ADDRESS` (after deploy)
   - `NEXT_PUBLIC_DEPLOYMENT_BLOCK` (after deploy)
   - optionally `NEXT_PUBLIC_SEPOLIA_RPC_URL`

## Compile and test contract

```bash
npm run hardhat:compile
npm run hardhat:test
```

## Deploy to Sepolia

1. Fund deployer wallet from a Sepolia faucet.
2. Run:
   ```bash
   npm run deploy:sepolia
   ```
3. Copy printed contract address and deployment block into:
   - this README ("Deployed contract" section)
   - `.env.local` values `NEXT_PUBLIC_TIPJAR_ADDRESS` and `NEXT_PUBLIC_DEPLOYMENT_BLOCK`

## Run frontend

```bash
npm run dev
```

Open `http://localhost:3000`.

## Acceptance criteria mapping

1. Wall entries are loaded from decoded `TipSent` logs (`queryFilter`) and updated from event subscription (`contract.on`).
2. Contract enforces note length with `MAX_NOTE_LENGTH` and `NoteTooLong`.
3. `withdraw()` has owner restriction + `nonReentrant`, and updates `totalWithdrawn` before transfer.
4. Event declares and emits note as plain (non-indexed) `string`.
5. Emitted amount comes from `msg.value`.
6. Sender comes from `msg.sender`.
7. `withdraw()` is `onlyOwner`.
8. Frontend handles user-rejected wallet prompts in a dedicated branch.
9. Frontend checks `receipt.status` and handles revert separately.
10. Secrets are env-only; no key or authenticated endpoint is committed.
