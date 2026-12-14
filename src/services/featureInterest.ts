// Learner-side client for feature-interest signals (e.g. tutor booking).
// Posts to the learner backend, which records the interest for the admin team.

import { authHeaders } from './tokenService';

export interface FeatureInterestInput {
  feature: 'tutor_booking';
  dialect?: string;
  message?: string;
}

export class FeatureInterestError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'FeatureInterestError';
    this.status = status;
  }
}

export async function submitFeatureInterest(
  input: FeatureInterestInput
): Promise<{ success: boolean }> {
  const res = await fetch('/api/sulti/feature-interest', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(await authHeaders()),
    },
    body: JSON.stringify(input),
  });

  let payload: any = null;
  try {
    payload = await res.json();
  } catch {
    payload = null;
  }

  if (!res.ok) {
    throw new FeatureInterestError(
      payload?.error || `Request failed with HTTP ${res.status}`,
      res.status
    );
  }
  return { success: true };
}
