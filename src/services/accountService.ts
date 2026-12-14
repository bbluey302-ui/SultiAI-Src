// Client for account deletion + the 30-day re-registration cooldown.
// The learner backend owns the cooldown table; these helpers never trust
// client state — they just call the API.

import { authHeaders } from './tokenService';

export interface CooldownCheck {
  blocked: boolean;
  availableAt: string | null;
}

export interface DeleteAccountResult {
  success: boolean;
  error?: string;
  cooldownUntil?: string;
}

/** Human-readable "try again after" message for a blocked email. */
export function cooldownMessage(availableAt: string | null): string {
  const date = availableAt
    ? new Date(availableAt).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : null;
  return (
    'This email was permanently deleted from SultiAI. For security, you cannot ' +
    'sign in or create a new account with it for 30 days' +
    (date ? ` — you can try again on ${date}.` : '.')
  );
}

/**
 * Check whether an email is inside the post-deletion cooldown window.
 * Fails open (not blocked) when the server is unreachable so a backend
 * outage never locks learners out of the login screen.
 */
export async function checkAccountCooldown(email: string): Promise<CooldownCheck> {
  try {
    const res = await fetch('/api/account/cooldown-check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    if (!res.ok) return { blocked: false, availableAt: null };
    const data = await res.json();
    return { blocked: Boolean(data?.blocked), availableAt: data?.availableAt ?? null };
  } catch {
    return { blocked: false, availableAt: null };
  }
}

/** Permanently delete the signed-in learner's account. */
export async function deleteMyAccount(): Promise<DeleteAccountResult> {
  try {
    const res = await fetch('/api/account/delete', {
      method: 'POST',
      headers: { ...(await authHeaders()) },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        success: false,
        error: data?.error || 'Could not delete the account. Please try again.',
      };
    }
    return { success: true, cooldownUntil: data?.cooldownUntil };
  } catch {
    return { success: false, error: 'Could not reach the server. Please try again.' };
  }
}
