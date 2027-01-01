import Bila from '@usebila/sdk';

/** What the SDK sends, without asking Bila. */
function record() {
  const sent: { path: string; body: unknown }[] = [];
  const client = new Bila({
    apiKey: 'My API Key',
    fetch: async (url, init) => {
      sent.push({ path: new URL(String(url)).pathname, body: JSON.parse(String(init?.body)) });
      return Response.json({ status: true, message: 'ok' });
    },
  });
  return { client, sent };
}

describe('requests that move money', () => {
  test('a payout to a bank account', async () => {
    const { client, sent } = record();
    const body = {
      amount: 1000,
      reference: 'payout-0001',
      accountNumber: '1234567890',
      bankId: 'zanaco',
      swiftCode: 'ZNCOZMLU',
    };
    await client.transfers.initiateBankTransfer(body);
    expect(sent).toEqual([{ path: '/api/v1/bila/transfers/bank-account', body }]);
  });

  test('a payout to a saved bank account', async () => {
    const { client, sent } = record();
    const body = { amount: 1000, reference: 'payout-0002', transferRecipientId: 'cmrv3a1xk0007qci3w5n6b2yc' };
    await client.transfers.initiateBankTransfer(body);
    expect(sent).toEqual([{ path: '/api/v1/bila/transfers/bank-account', body }]);
  });

  test('a saved bank account', async () => {
    const { client, sent } = record();
    const body = {
      accountNumber: '1234567890',
      bankBranch: 'Lusaka Main',
      bankId: 'zanaco',
      swiftCode: 'ZNCOZMLU',
    };
    await client.transferRecipients.createBankAccount(body);
    expect(sent).toEqual([{ path: '/api/v1/bila/transfer-recipients/bank-account', body }]);
  });

  test('a payment without a wallet, which goes to the main one', async () => {
    const { client, sent } = record();
    const body = {
      amount: 100,
      reference: 'order-0001',
      phone: '0960000000',
      operator: 'mtn',
      country: 'zm',
    } as const;
    await client.collections.initiateMobileMoneyCollection(body);
    expect(sent).toEqual([{ path: '/api/v1/bila/collections/mobile-money', body }]);
  });
});
