# Changelog

## 1.1.0

### Features

- **Webhooks:** `client.webhooks.verify()` checks that a webhook came from Bila and reads it, in one call
- **Collections:** `walletId` is optional. Without it, the money goes to your main wallet
- **Transfer recipients:** saved bank accounts now show their `bankBranch`, `sortCode` and `swiftCode`

### Bug Fixes

- **Transfers:** `initiateBankTransfer()` takes the recipient's `swiftCode`, which Bila needs. It no longer asks for `accountId`, which Bila refuses
- **Transfer recipients:** `createBankAccount()` takes `bankBranch`, `swiftCode` and `sortCode`. Bila needs the first two

TypeScript now refuses these two calls without the new fields. Bila already did.

### Documentation

- A shorter page for npm and GitHub, and a new cover
- Samples use `0960000000`, the number from our guides

## 1.0.1

A new page for npm and GitHub, with samples for payments, errors, webhooks and payouts. The code is the same as in 1.0.0.

## 1.0.0 (2026-06-03)

First stable release of the official Bila TypeScript SDK, published as [`@usebila/sdk`](https://www.npmjs.com/package/@usebila/sdk).

### Features

- **Accounts** — retrieve accounts, list accounts, and check balances
- **Banks** — list supported banks and financial institutions
- **Collections** — collect payments via mobile money, including status lookup by reference
- **Transfers** — send payouts via bank transfer and mobile money, including status lookup by reference
- **Transfer recipients** — create and manage bank account and mobile money payout recipients
- **Transactions** — retrieve and list transaction history
- **Resolve** — verify bank account and mobile money account details
- **Webhooks** — create, update, list, and deactivate webhooks; view deliveries and events; rotate secrets
- **Client** — typed request/response models, production and sandbox environments, and structured API errors

### Documentation

- README with installation, usage, error handling, and runnable examples
- API reference in [api.md](api.md)
