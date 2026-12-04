// Session flag for the wearable OAuth round trip.
//
// Google sign-in always returns to `/auth/callback` → `/`. When OAuth was
// started from the wearable sign-in screen, App reads this flag after the
// session is restored and routes the user back to `/wearable`.

const WEARABLE_RETURN_KEY = 'sulti.wearable.return';

export function markWearableAuthReturn(): void {
  try {
    sessionStorage.setItem(WEARABLE_RETURN_KEY, '1');
  } catch {
    // ignore storage failures
  }
}

export function consumeWearableAuthReturn(): boolean {
  try {
    if (sessionStorage.getItem(WEARABLE_RETURN_KEY) !== '1') return false;
    sessionStorage.removeItem(WEARABLE_RETURN_KEY);
    return true;
  } catch {
    return false;
  }
}
