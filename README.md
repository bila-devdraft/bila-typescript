![Bila SDK. Mobile money in your code.](https://raw.githubusercontent.com/bila-devdraft/bila-typescript/main/.github/assets/cover.webp)

The official [Bila](https://usebila.com) SDK for TypeScript and JavaScript. Take mobile money payments in Zambia and send payouts from your website or app.

[Guide](https://docs.usebila.com/docs/sdks/type-script-sdk) · [API reference](https://docs.usebila.com/docs/api-reference/introduction) · [Get a test key](https://docs.usebila.com/docs/developers/quickstart)

## Install

```bash
npm install @usebila/sdk
```

It works with [Node.js](https://nodejs.org) 20 or newer, and types are included. Use it on your server only, never in a browser or a mobile app.

## Take a payment

Follow the [quickstart](https://docs.usebila.com/docs/developers/quickstart) to get a test key, and save it as `BILA_API_KEY`.

```ts
import Bila from '@usebila/sdk';

const client = new Bila({ environment: 'sandbox' });
const reference = 'yourbusiness-order-0001'; // new for each payment

const payment = await client.collections.initiateMobileMoneyCollection({
  amount: 100, // in kwacha
  reference,
  phone: '0960000000',
  operator: 'mtn', // or 'airtel', or 'zamtel'
  country: 'zm',
});

console.log(payment.data?.status); // pending
```

The customer gets a prompt on their phone and approves it with their PIN. In the sandbox there is no prompt, and the payment completes by itself within a few minutes.

Save the `reference` with the order first. You need it to look the payment up.

## Check that it was paid

```ts
const result = await client.collections.getStatusByReference(reference);

if (result.data?.status === 'successful') {
  // The customer has paid
}
```

## Get told when it's paid

[Add a webhook](https://docs.usebila.com/docs/webhooks#add-a-webhook) and save its signing secret as `BILA_WEBHOOK_SECRET`. With [Express](https://expressjs.com):

```ts
import express from 'express';

const app = express();

app.post('/webhook', express.text({ type: '*/*' }), (req, res) => {
  // Stops here if the call didn't come from Bila
  const event = client.webhooks.verify(req.body, req.headers);
  res.sendStatus(200);
  // Look event.reference up before you mark the order as paid
});

app.listen(3000);
```

Put this route above `express.json()`. The same event can come more than once, so act on it only once.

## Send a payout

To a phone:

```ts
await client.transfers.initiateMobileMoneyTransfer({
  amount: 20,
  reference: 'yourbusiness-payout-0001',
  phone: '0960000000',
  operator: 'mtn',
  country: 'zm',
  recipientName: 'Jane Doe',
});
```

To a bank account:

```ts
await client.transfers.initiateBankTransfer({
  amount: 500,
  reference: 'yourbusiness-payout-0002',
  bankId: 'zanaco', // from client.banks.list()
  accountNumber: '1234567890',
  swiftCode: 'ZNCOZMLU', // ask the recipient for theirs
  recipientName: 'Jane Doe',
});
```

The money comes from your main wallet, which has to cover the amount and the fee.

**Look a payout up before you send it again**, whatever the error was. With a new reference, Bila pays it a second time. [If a payout gets no answer](https://docs.usebila.com/docs/developers/transfers/overview#if-you-get-no-answer)

## If a call fails

When Bila refuses a request, the SDK throws a `Bila.APIError` that says why. [What each message means](https://docs.usebila.com/docs/developers/errors)

**If there is no answer, don't start a new payment.** The customer may still pay the first one. The SDK tries twice more by itself, and the same reference never charges anyone twice. If it still fails, look the payment up:

| Answer       | What to do                                                          |
| ------------ | ------------------------------------------------------------------- |
| `pending`    | Look it up again later                                              |
| `successful` | The customer has paid                                               |
| `failed`     | Try again with a new reference                                      |
| `404`        | Bila has no record of it yet. Send it again with the same reference |

## Go live

Use a live key and change `environment` to `'production'`. Live has its own webhooks and list of allowed addresses. [How to go live](https://docs.usebila.com/docs/sandbox/go-live)

## Help

Email [support@usebila.com](mailto:support@usebila.com) with the payment's `reference` and the time. Never send us your secret key. For a security problem, use the subject "Security: Bila SDK".

Not in the SDK yet: [adding wallets](https://docs.usebila.com/docs/developers/accounts/overview) and [Bila Platforms](https://docs.usebila.com/docs/platforms/overview). Send those requests yourself with the same key.

Building with an AI assistant? [Bila MCP](https://docs.usebila.com/docs/developers/ai/bila-mcp) lets it read our docs and test your checkout.
