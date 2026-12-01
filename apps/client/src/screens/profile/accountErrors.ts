// What the profile's account forms show for an error from the API (tasks P3-D3 and P3-D4).
import { ApiClientError } from '../../api/client.ts';
import { AUTH_MESSAGES } from '../../auth/validation.ts';

export type AccountField = 'displayName' | 'currentPassword' | 'newPassword' | 'password';

export interface AccountErrorText {
  fields: Partial<Record<AccountField, string>>;
  form: string | null;
}

const FIELDS: readonly string[] = ['displayName', 'currentPassword', 'newPassword', 'password'];

/**
 * A wrong password (401 INVALID_CREDENTIALS) goes beside `passwordField`; a 400 VALIDATION
 * error goes beside each field it names; anything else is one message for the form.
 */
export function describeAccountError(
  error: unknown,
  passwordField: AccountField,
): AccountErrorText {
  if (!(error instanceof ApiClientError)) return { fields: {}, form: AUTH_MESSAGES.unexpected };
  switch (error.code) {
    case 'INVALID_CREDENTIALS':
      return { fields: { [passwordField]: 'That password is not right.' }, form: null };
    case 'VALIDATION': {
      const fields: AccountErrorText['fields'] = {};
      const list = (error.details as { fields?: unknown } | null | undefined)?.fields;
      for (const item of Array.isArray(list) ? list : []) {
        const { path, message } = (item ?? {}) as { path?: unknown; message?: unknown };
        if (typeof path === 'string' && FIELDS.includes(path) && typeof message === 'string') {
          fields[path as AccountField] ??= message;
        }
      }
      return Object.keys(fields).length > 0
        ? { fields, form: null }
        : { fields: {}, form: AUTH_MESSAGES.rejected };
    }
    case 'RATE_LIMITED':
      return { fields: {}, form: AUTH_MESSAGES.rateLimited };
    case 'NETWORK_ERROR':
      return { fields: {}, form: AUTH_MESSAGES.network };
    case 'UNAUTHENTICATED':
      return { fields: {}, form: 'Your session has ended. Log in again.' };
    default:
      return { fields: {}, form: AUTH_MESSAGES.unexpected };
  }
}
