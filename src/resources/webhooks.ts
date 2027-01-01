// File generated from our OpenAPI spec by Stainless. See CONTRIBUTING.md for details.

import { BilaError, WebhookVerificationError } from '../core/error';
import { APIResource } from '../core/resource';
import * as AccountsAPI from './accounts';
import { APIPromise } from '../core/api-promise';
import { RequestOptions } from '../internal/request-options';
import { concatBytes, decodeUTF8, encodeUTF8 } from '../internal/utils/bytes';
import { readEnv } from '../internal/utils/env';
import { path } from '../internal/utils/path';
import { hmacSha256, isSameText } from '../lib/webhook-signature';

/** How far the time in a webhook may be from now, in seconds. */
const MAX_WEBHOOK_AGE = 300;

/**
 * Webhook configuration and delivery history
 */
export class Webhooks extends APIResource {
  /**
   * Create a webhook config
   *
   * @example
   * ```ts
   * const webhook = await client.webhooks.create({
   *   events: ['payment.completed', 'withdrawal.completed'],
   *   url: 'https://example.com/webhooks',
   * });
   * ```
   */
  create(body: WebhookCreateParams, options?: RequestOptions): APIPromise<WebhookCreateResponse> {
    return this._client.post('/api/v1/bila/webhooks', { body, ...options });
  }

  /**
   * Update a webhook config
   *
   * @example
   * ```ts
   * const webhook = await client.webhooks.update(
   *   '68f11209-451f-4a15-bfcd-d916eb8b09f4',
   * );
   * ```
   */
  update(id: string, body: WebhookUpdateParams, options?: RequestOptions): APIPromise<WebhookUpdateResponse> {
    return this._client.patch(path`/api/v1/bila/webhooks/${id}`, { body, ...options });
  }

  /**
   * List webhook configs
   *
   * @example
   * ```ts
   * const webhooks = await client.webhooks.list();
   * ```
   */
  list(options?: RequestOptions): APIPromise<WebhookListResponse> {
    return this._client.get('/api/v1/bila/webhooks', options);
  }

  /**
   * Deactivate a webhook
   *
   * @example
   * ```ts
   * const bilaResponse = await client.webhooks.deactivate(
   *   '68f11209-451f-4a15-bfcd-d916eb8b09f4',
   * );
   * ```
   */
  deactivate(id: string, options?: RequestOptions): APIPromise<AccountsAPI.BilaResponse> {
    return this._client.delete(path`/api/v1/bila/webhooks/${id}`, options);
  }

  /**
   * Get delivery history
   *
   * @example
   * ```ts
   * const response = await client.webhooks.getDeliveries(
   *   '68f11209-451f-4a15-bfcd-d916eb8b09f4',
   * );
   * ```
   */
  getDeliveries(
    id: string,
    query: WebhookGetDeliveriesParams | null | undefined = {},
    options?: RequestOptions,
  ): APIPromise<WebhookGetDeliveriesResponse> {
    return this._client.get(path`/api/v1/bila/webhooks/${id}/deliveries`, { query, ...options });
  }

  /**
   * List webhook event types
   *
   * @example
   * ```ts
   * const response = await client.webhooks.listEvents();
   * ```
   */
  listEvents(options?: RequestOptions): APIPromise<WebhookListEventsResponse> {
    return this._client.get('/api/v1/bila/webhooks/events', options);
  }

  /**
   * Rotate webhook signing secret
   *
   * @example
   * ```ts
   * const response = await client.webhooks.rotateSecret(
   *   '68f11209-451f-4a15-bfcd-d916eb8b09f4',
   * );
   * ```
   */
  rotateSecret(id: string, options?: RequestOptions): APIPromise<WebhookRotateSecretResponse> {
    return this._client.post(path`/api/v1/bila/webhooks/${id}/rotate-secret`, options);
  }

  /**
   * Check that a webhook came from Bila, and read it. Throws a
   * `WebhookVerificationError` if it didn't, or if it is more than five minutes old.
   *
   * @param body - The body exactly as it arrived, as text or bytes. Parsed JSON can't be checked.
   * @param headers - The headers of the request, such as `req.headers`.
   * @param secret - The webhook's signing secret. Defaults to `process.env['BILA_WEBHOOK_SECRET']`.
   *
   * @example
   * ```ts
   * app.post('/webhook', express.text({ type: '*\/*' }), (req, res) => {
   *   const event = client.webhooks.verify(req.body, req.headers);
   *   res.sendStatus(200);
   * });
   * ```
   */
  verify(
    body: string | Uint8Array,
    headers: WebhookHeaders,
    secret: string | undefined = readEnv('BILA_WEBHOOK_SECRET'),
  ): WebhookEvent {
    if (!secret) {
      throw new BilaError(
        "The BILA_WEBHOOK_SECRET environment variable is missing or empty; either provide it, or pass the webhook's signing secret to webhooks.verify() after the headers.",
      );
    }

    const signature = readHeader(headers, 'x-bila-signature');
    const time = readHeader(headers, 'x-bila-timestamp');
    if (!signature || !time) {
      throw new WebhookVerificationError('This webhook is not signed by Bila.');
    }
    // Written this way round, because a time that isn't a number is never recent.
    if (!(Math.abs(Date.now() / 1000 - Number(time)) <= MAX_WEBHOOK_AGE)) {
      throw new WebhookVerificationError(
        "This webhook is more than five minutes old, or this server's clock is wrong.",
      );
    }
    if (typeof body !== 'string' && !ArrayBuffer.isView(body)) {
      throw new WebhookVerificationError(
        'The body of a webhook can only be checked exactly as it arrived, as text or bytes. In Express, put the route above express.json() and use express.text().',
      );
    }

    const signed = concatBytes([encodeUTF8(`${time}.`), typeof body === 'string' ? encodeUTF8(body) : body]);
    if (!isSameText(signature, `sha256=${hmacSha256(encodeUTF8(secret), signed)}`)) {
      throw new WebhookVerificationError(
        'The signature of this webhook is wrong. Check that the secret belongs to this webhook, and that the body is exactly as it arrived.',
      );
    }

    return JSON.parse(typeof body === 'string' ? body : decodeUTF8(body));
  }
}

/** Plain objects can have header names in any case. */
function readHeader(headers: WebhookHeaders, name: string): string {
  if (typeof headers.get === 'function') return headers.get(name) ?? '';
  const [, value] = Object.entries(headers).find(([key]) => key.toLowerCase() === name) ?? [];
  return String(value ?? '');
}

/**
 * The headers of a request, such as `req.headers` in Express or `request.headers` in Next.js
 */
export type WebhookHeaders = Headers | { readonly [name: string]: string | readonly string[] | undefined };

/**
 * What a webhook says. These are the fields of payments and payouts, and other
 * events can have more. The name of the event is in the `X-Bila-Event` header.
 * [What each event holds](https://docs.usebila.com/docs/webhooks#what-you-receive)
 */
export interface WebhookEvent {
  /**
   * ID of the payment or payout
   */
  id: string;

  /**
   * Amount in kwacha, without fees
   */
  amount?: number;

  /**
   * Payouts only: Bila's fee
   */
  fee?: number;

  /**
   * Payment links only: the order number in the link. The customer can change it
   */
  merchantReference?: string | null;

  /**
   * Payment links only
   */
  paymentLinkId?: string | null;

  /**
   * The reference you sent, or Bila's own if you didn't start it with the API
   */
  reference?: string | null;

  /**
   * In capitals, unlike in the API: there it is `pending`, `successful` or `failed`
   */
  status?: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | (string & {});

  /**
   * Payouts only: the amount and the fee together
   */
  total?: number;

  /**
   * ID of the transaction
   */
  transactionId?: string;

  /**
   * Any other field of the event
   */
  [field: string]: unknown;
}

export interface WebhookCreateResponse extends AccountsAPI.BilaResponse {
  data?: WebhookCreateResponse.Data;
}

export namespace WebhookCreateResponse {
  export interface Data {
    /**
     * Webhook config UUID
     */
    id: string;

    createdAt: string;

    /**
     * Subscribed event types
     */
    events: Array<string>;

    /**
     * Whether the webhook is active
     */
    isActive: boolean;

    /**
     * Merchant UUID
     */
    merchantId: string;

    /**
     * Signing secret; plaintext only on create/rotate-secret, otherwise masked
     */
    secret: string;

    updatedAt: string;

    /**
     * Webhook endpoint URL
     */
    url: string;
  }
}

export interface WebhookUpdateResponse extends AccountsAPI.BilaResponse {
  data?: WebhookUpdateResponse.Data;
}

export namespace WebhookUpdateResponse {
  export interface Data {
    /**
     * Webhook config UUID
     */
    id: string;

    createdAt: string;

    /**
     * Subscribed event types
     */
    events: Array<string>;

    /**
     * Whether the webhook is active
     */
    isActive: boolean;

    /**
     * Merchant UUID
     */
    merchantId: string;

    /**
     * Signing secret; plaintext only on create/rotate-secret, otherwise masked
     */
    secret: string;

    updatedAt: string;

    /**
     * Webhook endpoint URL
     */
    url: string;
  }
}

export interface WebhookListResponse extends AccountsAPI.BilaResponse {
  data?: Array<WebhookListResponse.Data>;
}

export namespace WebhookListResponse {
  export interface Data {
    /**
     * Webhook config UUID
     */
    id: string;

    createdAt: string;

    /**
     * Subscribed event types
     */
    events: Array<string>;

    /**
     * Whether the webhook is active
     */
    isActive: boolean;

    /**
     * Merchant UUID
     */
    merchantId: string;

    /**
     * Signing secret; plaintext only on create/rotate-secret, otherwise masked
     */
    secret: string;

    updatedAt: string;

    /**
     * Webhook endpoint URL
     */
    url: string;
  }
}

export interface WebhookGetDeliveriesResponse extends AccountsAPI.BilaResponse {
  data?: WebhookGetDeliveriesResponse.Data;
}

export namespace WebhookGetDeliveriesResponse {
  export interface Data {
    /**
     * List of webhook deliveries
     */
    data: Array<Data.Data>;

    /**
     * Pagination metadata
     */
    meta: Data.Meta;
  }

  export namespace Data {
    export interface Data {
      /**
       * Delivery UUID
       */
      id: string;

      /**
       * Number of delivery attempts
       */
      attempts: number;

      createdAt: string;

      /**
       * When the delivery succeeded
       */
      deliveredAt: string | null;

      /**
       * Webhook event type
       */
      eventType: string;

      /**
       * When the delivery permanently failed
       */
      failedAt: string | null;

      /**
       * Maximum delivery attempts
       */
      maxAttempts: number;

      /**
       * When the next retry is scheduled
       */
      nextRetryAt: string | null;

      /**
       * Event payload JSON as stored for delivery
       */
      payload: { [key: string]: unknown };

      /**
       * Response body from the merchant endpoint (truncated)
       */
      responseBody: string | null;

      /**
       * HTTP status code from the merchant endpoint
       */
      responseStatus: number | null;

      /**
       * Delivery status
       */
      status: 'QUEUED' | 'DELIVERED' | 'FAILED' | 'RETRYING';

      /**
       * Webhook config UUID
       */
      webhookConfigId: string;
    }

    /**
     * Pagination metadata
     */
    export interface Meta {
      /**
       * Current page number
       */
      currentPage: number;

      /**
       * Total number of pages
       */
      pageCount: number;

      /**
       * Items per page
       */
      perPage: number;

      /**
       * Total number of records
       */
      total: number;
    }
  }
}

export interface WebhookListEventsResponse extends AccountsAPI.BilaResponse {
  data?: Array<string>;
}

export interface WebhookRotateSecretResponse extends AccountsAPI.BilaResponse {
  data?: WebhookRotateSecretResponse.Data;
}

export namespace WebhookRotateSecretResponse {
  export interface Data {
    /**
     * New signing secret (64-character hex, shown once)
     */
    secret: string;
  }
}

export interface WebhookCreateParams {
  /**
   * Event types to subscribe to
   */
  events: Array<
    | 'order.created'
    | 'order.paid'
    | 'order.cancelled'
    | 'stock.low'
    | 'payment.created'
    | 'payment.completed'
    | 'payment.failed'
    | 'collection.pending'
    | 'collection.completed'
    | 'collection.failed'
    | 'withdrawal.created'
    | 'withdrawal.completed'
    | 'withdrawal.failed'
    | 'transaction.updated'
    | 'transfer.pending'
    | 'transfer.completed'
    | 'transfer.failed'
    | 'settlement.completed'
  >;

  /**
   * Webhook endpoint URL
   */
  url: string;
}

export interface WebhookUpdateParams {
  /**
   * Event types to subscribe to
   */
  events?: Array<
    | 'order.created'
    | 'order.paid'
    | 'order.cancelled'
    | 'stock.low'
    | 'payment.created'
    | 'payment.completed'
    | 'payment.failed'
    | 'collection.pending'
    | 'collection.completed'
    | 'collection.failed'
    | 'withdrawal.created'
    | 'withdrawal.completed'
    | 'withdrawal.failed'
    | 'transaction.updated'
    | 'transfer.pending'
    | 'transfer.completed'
    | 'transfer.failed'
    | 'settlement.completed'
  >;

  /**
   * Whether the webhook is active
   */
  isActive?: boolean;

  /**
   * Webhook endpoint URL
   */
  url?: string;
}

export interface WebhookGetDeliveriesParams {
  /**
   * ISO 8601 end of createdAt range (inclusive)
   */
  endDate?: string;

  /**
   * Filter by event type
   */
  eventType?: string;

  /**
   * Page number
   */
  page?: number;

  /**
   * Items per page
   */
  perPage?: number;

  /**
   * ISO 8601 start of createdAt range (inclusive)
   */
  startDate?: string;

  /**
   * Filter by status (QUEUED, DELIVERED, FAILED, RETRYING)
   */
  status?: string;
}

export declare namespace Webhooks {
  export {
    type WebhookEvent as WebhookEvent,
    type WebhookHeaders as WebhookHeaders,
    type WebhookCreateResponse as WebhookCreateResponse,
    type WebhookUpdateResponse as WebhookUpdateResponse,
    type WebhookListResponse as WebhookListResponse,
    type WebhookGetDeliveriesResponse as WebhookGetDeliveriesResponse,
    type WebhookListEventsResponse as WebhookListEventsResponse,
    type WebhookRotateSecretResponse as WebhookRotateSecretResponse,
    type WebhookCreateParams as WebhookCreateParams,
    type WebhookUpdateParams as WebhookUpdateParams,
    type WebhookGetDeliveriesParams as WebhookGetDeliveriesParams,
  };
}
