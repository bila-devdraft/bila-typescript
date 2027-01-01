import { createHmac, randomBytes } from 'node:crypto';
import { hmacSha256, isSameText } from '@usebila/sdk/lib/webhook-signature';

const node = (key: Uint8Array, message: Uint8Array) =>
  createHmac('sha256', key).update(message).digest('hex');
const bytes = (hex: string) => new Uint8Array(Buffer.from(hex, 'hex'));
const text = (value: string) => new Uint8Array(Buffer.from(value));

describe('hmacSha256', () => {
  // RFC 4231, except its fifth example, which cuts the answer short.
  test.each([
    [
      bytes('0b'.repeat(20)),
      text('Hi There'),
      'b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7',
    ],
    [
      text('Jefe'),
      text('what do ya want for nothing?'),
      '5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843',
    ],
    [
      bytes('aa'.repeat(20)),
      bytes('dd'.repeat(50)),
      '773ea91e36800e46854db8ebd09181a72959098b3ef8c122d9635514ced565fe',
    ],
    [
      bytes('0102030405060708090a0b0c0d0e0f10111213141516171819'),
      bytes('cd'.repeat(50)),
      '82558a389a443c0ea4cc819899f2083a85f0faa3e578f8077a2e3ff46729665b',
    ],
    [
      bytes('aa'.repeat(131)),
      text('Test Using Larger Than Block-Size Key - Hash Key First'),
      '60e431591ee0b67f0d8a26aacbf5b77f8e0bc6213728c5140546040f0ee37f54',
    ],
    [
      bytes('aa'.repeat(131)),
      text(
        'This is a test using a larger than block-size key and a larger than block-size data. The key needs to be hashed before being used by the HMAC algorithm.',
      ),
      '9b09ffa71b942fcb27635fbcd5b0e944bfdc63644f0713938a7f51535c3a35e2',
    ],
  ])('matches the examples of the standard', (key, message, expected) => {
    expect(hmacSha256(key, message)).toBe(expected);
  });

  test('matches Node for every length around the edges of a block', () => {
    const key = new Uint8Array(randomBytes(64));
    for (let length = 0; length <= 260; length++) {
      const message = new Uint8Array(randomBytes(length));
      expect(hmacSha256(key, message)).toBe(node(key, message));
      expect(hmacSha256(message, key)).toBe(node(message, key));
    }
  });

  test('matches Node for random keys and messages', () => {
    for (let i = 0; i < 2000; i++) {
      const key = new Uint8Array(randomBytes(1 + (i % 150)));
      const message = new Uint8Array(randomBytes((i * 37) % 3000));
      expect(hmacSha256(key, message)).toBe(node(key, message));
    }
  });

  test('matches Node for a message of several megabytes', () => {
    const key = text('secret');
    const message = new Uint8Array(randomBytes(5_000_000));
    expect(hmacSha256(key, message)).toBe(node(key, message));
  });
});

test('isSameText', () => {
  expect(isSameText('', '')).toBe(true);
  expect(isSameText('sha256=ab', 'sha256=ab')).toBe(true);
  expect(isSameText('sha256=ab', 'sha256=ac')).toBe(false);
  expect(isSameText('sha256=ab', 'sha256=AB')).toBe(false);
  expect(isSameText('sha256=ab', 'sha256=abc')).toBe(false);
  expect(isSameText('sha256=ab', '')).toBe(false);
  // The same in their last eight bits only.
  expect(isSameText('a', '\u0161')).toBe(false);
});
