import Bila, { APIError, BilaError, WebhookVerificationError } from '@usebila/sdk';
import { createHmac } from 'node:crypto';

const SECRET = 'a'.repeat(64);
const client = new Bila({ apiKey: 'My API Key' });
const now = () => Math.floor(Date.now() / 1000);

/** What Bila's server does. */
const sign = (body: string, time: number | string = now(), secret = SECRET) => ({
  'content-type': 'application/json',
  'x-bila-event': 'payment.completed',
  'x-bila-timestamp': String(time),
  'x-bila-signature': `sha256=${createHmac('sha256', secret).update(`${time}.${body}`).digest('hex')}`,
});

const payment = {
  id: 'cmrv2k8qa0004qci3h7d1z9ne',
  transactionId: 'cmrv2k8qb0005qci3m2x8p4lt',
  reference: 'yourbusiness-order-0001',
  status: 'COMPLETED',
  amount: 100.5,
};
const BODY = JSON.stringify(payment);

const refused = (check: () => unknown) => {
  try {
    check();
  } catch (error) {
    return error;
  }
  throw new Error('This should have been refused');
};

describe('webhooks.verify', () => {
  const env = process.env;
  beforeEach(() => {
    process.env = { ...env, BILA_WEBHOOK_SECRET: SECRET };
  });
  afterEach(() => {
    process.env = env;
  });

  test('gives the event back', () => {
    const event = client.webhooks.verify(BODY, sign(BODY));
    expect(event).toEqual(payment);
    // These have to compile.
    const status: string | undefined = event.status;
    const amount: number | undefined = event.amount;
    expect([status, amount]).toEqual(['COMPLETED', 100.5]);
  });

  test('answers right away, without a promise and without asking Bila', () => {
    const fetch = jest.fn();
    const offline = new Bila({ apiKey: 'My API Key', fetch });
    expect(offline.webhooks.verify(BODY, sign(BODY))).not.toHaveProperty('then');
    expect(fetch).not.toHaveBeenCalled();
  });

  test('reads letters that take more than one byte', () => {
    const body = JSON.stringify({ ...payment, reference: 'Ünïcode-é-✓-🙂' });
    expect(client.webhooks.verify(body, sign(body)).reference).toBe('Ünïcode-é-✓-🙂');
    expect(client.webhooks.verify(Buffer.from(body), sign(body)).reference).toBe('Ünïcode-é-✓-🙂');
  });

  test.each([
    ['text', BODY],
    ['a Buffer', Buffer.from(BODY)],
    ['bytes', new Uint8Array(Buffer.from(BODY))],
    ['a part of more bytes', new Uint8Array(Buffer.from(`##${BODY}##`)).subarray(2, 2 + BODY.length)],
  ])('takes the body as %s', (_, body) => {
    expect(client.webhooks.verify(body, sign(BODY))).toEqual(payment);
  });

  test('takes headers as frameworks give them', () => {
    const headers = sign(BODY);
    const upper = Object.fromEntries(
      Object.entries(headers).map(([name, value]) => [name.toUpperCase(), value]),
    );
    const lists = Object.fromEntries(Object.entries(headers).map(([name, value]) => [name, [value]]));
    for (const shape of [
      headers,
      new Headers(headers),
      upper,
      lists,
      { ':method': 'POST', ...headers },
      { get: 'a header with this name', ...headers },
      Object.assign(Object.create(null), headers),
    ]) {
      expect(client.webhooks.verify(BODY, shape)).toEqual(payment);
    }
  });

  test('takes another secret, for a second webhook', () => {
    const other = 'b'.repeat(64);
    const headers = sign(BODY, now(), other);
    expect(client.webhooks.verify(BODY, headers, other)).toEqual(payment);
    expect(refused(() => client.webhooks.verify(BODY, headers))).toBeInstanceOf(WebhookVerificationError);
  });

  test.each([
    ['a changed amount', BODY.replace('100.5', '900.5'), sign(BODY)],
    ['another secret', BODY, sign(BODY, now(), 'c'.repeat(64))],
    ['a new time on an old signature', BODY, { ...sign(BODY), 'x-bila-timestamp': String(now() - 9) }],
    ['the same numbers written in another way', `${BODY} `, sign(BODY)],
    ['a signature without its start', BODY, strip(sign(BODY))],
    ['a signature in capitals', BODY, change(sign(BODY), (s) => s.toUpperCase())],
    ['a signature with one wrong letter', BODY, change(sign(BODY), lastLetter)],
    ['a signature that is too short', BODY, change(sign(BODY), (s) => s.slice(0, -1))],
    ['only the start of a signature', BODY, change(sign(BODY), () => 'sha256=')],
    ['two signatures', BODY, { ...sign(BODY), 'x-bila-signature': [sign(BODY)['x-bila-signature'], 'x'] }],
    ['nothing in it', '', sign(BODY)],
  ] as const)('refuses %s', (_, body, headers) => {
    const error = refused(() => client.webhooks.verify(body, headers));
    expect(error).toBeInstanceOf(WebhookVerificationError);
    expect((error as Error).message).toContain('signature of this webhook is wrong');
  });

  test.each([
    ['no signature', { 'x-bila-timestamp': String(now()) }],
    ['an empty signature', { ...sign(BODY), 'x-bila-signature': '' }],
    ['no time', { 'x-bila-signature': sign(BODY)['x-bila-signature'] }],
    ['no headers at all', {}],
  ])('refuses %s', (_, headers) => {
    const error = refused(() => client.webhooks.verify(BODY, headers));
    expect(error).toBeInstanceOf(WebhookVerificationError);
    expect((error as Error).message).toContain('not signed by Bila');
  });

  // Signed with the right secret, so only the time can be what is refused.
  test.each(['abc', 'NaN', 'Infinity', '-1', '0', ' ', `${now()}000`, now() - 302, now() + 302])(
    'refuses the time %p',
    (time) => {
      const error = refused(() => client.webhooks.verify(BODY, sign(BODY, time)));
      expect(error).toBeInstanceOf(WebhookVerificationError);
      expect((error as Error).message).toContain('five minutes');
    },
  );

  test.each([-295, 295])('takes one that is %d seconds off', (seconds) => {
    expect(client.webhooks.verify(BODY, sign(BODY, now() + seconds))).toEqual(payment);
  });

  test.each([
    ['parsed JSON', payment],
    ['what Express makes of an empty body', {}],
    ['nothing', undefined],
  ])('says what to do when it gets %s', (_, body) => {
    const error = refused(() => client.webhooks.verify(body as any, sign(BODY)));
    expect(error).toBeInstanceOf(WebhookVerificationError);
    expect((error as Error).message).toContain('express.text()');
  });

  test('its error is the SDK’s own, and answers 400 by itself', () => {
    const error = refused(() => client.webhooks.verify(BODY, {}));
    expect(error).toBeInstanceOf(BilaError);
    expect(error).toBeInstanceOf(Bila.WebhookVerificationError);
    expect(error).not.toBeInstanceOf(APIError);
    expect(error).toMatchObject({ status: 400, statusCode: 400 });
  });

  // An empty secret would let anybody sign.
  test.each([undefined, '', '  '])('stops when the secret is %p', (secret) => {
    if (secret === undefined) delete process.env['BILA_WEBHOOK_SECRET'];
    else process.env['BILA_WEBHOOK_SECRET'] = secret;
    const error = refused(() => client.webhooks.verify(BODY, sign(BODY, now(), '')));
    expect(error).toBeInstanceOf(BilaError);
    // Our mistake, not the caller's, so it must not answer 400.
    expect(error).not.toBeInstanceOf(WebhookVerificationError);
    expect(error).not.toHaveProperty('status');
    expect((error as Error).message).toContain('BILA_WEBHOOK_SECRET');
    expect(() => client.webhooks.verify(BODY, sign(BODY, now(), ''), '')).toThrow('BILA_WEBHOOK_SECRET');
  });

  test('never puts the secret or the right signature in an error', () => {
    const headers = { ...sign(BODY), 'x-bila-signature': `sha256=${'0'.repeat(64)}` };
    const { message, stack } = refused(() => client.webhooks.verify(BODY, headers)) as Error;
    for (const hidden of [SECRET, sign(BODY)['x-bila-signature'].slice(7)]) {
      expect(`${message} ${stack}`).not.toContain(hidden);
    }
  });
});

type Signed = ReturnType<typeof sign>;
function change(headers: Signed, to: (signature: string) => string): Signed {
  return { ...headers, 'x-bila-signature': to(headers['x-bila-signature']) };
}
function strip(headers: Signed): Signed {
  return change(headers, (signature) => signature.replace('sha256=', ''));
}
function lastLetter(signature: string): string {
  return signature.slice(0, -1) + (signature.endsWith('0') ? '1' : '0');
}
