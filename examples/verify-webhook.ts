/**
 * Webhook check example
 *
 * To demonstrate how to check that a webhook
 * came from Bila, without a web framework.
 *
 * Needs the webhook's signing secret as BILA_WEBHOOK_SECRET.
 */

import http from 'node:http';
import Bila from '@usebila/sdk';

const client = new Bila({
  apiKey: process.env['BILA_API_KEY'] ?? 'sk_test_your_api_key_here',
  environment: 'sandbox',
});

async function receive(req: http.IncomingMessage, res: http.ServerResponse) {
  // The body exactly as it arrived. Parsed JSON can't be checked.
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk);

  const event: Bila.WebhookEvent = client.webhooks.verify(Buffer.concat(chunks), req.headers);
  // Answer first, so Bila doesn't send the event again.
  res.writeHead(200).end();
  console.log(req.headers['x-bila-event'], event.reference, event.status);
}

http
  .createServer((req, res) => {
    receive(req, res).catch((error) => {
      // 400 if it didn't come from Bila. With a 500, Bila sends it again later.
      const status = error instanceof Bila.WebhookVerificationError ? error.status : 500;
      res.writeHead(status).end();
      console.error(error);
    });
  })
  .listen(3000);
