// Deleted-account lifecycle: 30-day re-registration cooldown + data purge.
//
// The learner backend is the only writer/reader of `public.deleted_accounts`
// (service role). `resolveIdentity` consults `getAccountCooldown` so a deleted
// email is rejected on every metered/learner endpoint even if the Supabase
// auth user still exists (e.g. service-role deletion was unavailable).

import { supabaseServer, usingServiceRole } from './supabaseServer';

export const ACCOUNT_DELETION_COOLDOWN_DAYS = 30;
export const ACCOUNT_DELETION_COOLDOWN_MS = ACCOUNT_DELETION_COOLDOWN_DAYS * 24 * 60 * 60 * 1000;

export interface CooldownStatus {
  blocked: boolean;
  /** ISO timestamp when the cooldown lifts, or null when not blocked. */
  until: string | null;
}

const NOT_BLOCKED: CooldownStatus = { blocked: false, until: null };

// Short-lived cache so the per-request identity check does not hit Supabase
// on every AI call. Cooldowns are only ever created by this server, so a
// 60s stale window is acceptable.
const cooldownCache = new Map<string, { status: CooldownStatus; checkedAt: number }>();
const COOLDOWN_CACHE_TTL_MS = 60_000;

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Look up whether `email` is inside the post-deletion cooldown window. */
export async function getAccountCooldown(
  email: string | null | undefined
): Promise<CooldownStatus> {
  const clean = email ? normalizeEmail(email) : '';
  if (!clean || !supabaseServer) return NOT_BLOCKED;

  const cached = cooldownCache.get(clean);
  if (cached && Date.now() - cached.checkedAt < COOLDOWN_CACHE_TTL_MS) {
    return cached.status;
  }

  try {
    const { data, error } = await supabaseServer
      .from('deleted_accounts')
      .select('cooldown_until')
      .eq('email', clean)
      .gt('cooldown_until', new Date().toISOString())
      .order('deleted_at', { ascending: false })
      .limit(1);

    if (error) {
      console.warn('[AccountLifecycle] cooldown lookup failed:', error.message);
      return NOT_BLOCKED; // fail open — never lock learners out on a DB hiccup
    }

    const until = data && data.length > 0 ? (data[0].cooldown_until as string) : null;
    const status: CooldownStatus = until ? { blocked: true, until } : NOT_BLOCKED;
    cooldownCache.set(clean, { status, checkedAt: Date.now() });
    return status;
  } catch (err: any) {
    console.warn('[AccountLifecycle] cooldown lookup exception:', err?.message);
    return NOT_BLOCKED;
  }
}

/** Record a deletion so the email is blocked for the cooldown window. */
export async function recordAccountDeletion(
  email: string,
  supabaseId: string | null,
  reason = 'user_requested'
): Promise<string | null> {
  const clean = normalizeEmail(email);
  if (!clean || !supabaseServer) return null;

  const cooldownUntil = new Date(Date.now() + ACCOUNT_DELETION_COOLDOWN_MS).toISOString();
  try {
    const { error } = await supabaseServer.from('deleted_accounts').insert([
      {
        email: clean,
        supabase_id: supabaseId,
        deleted_at: new Date().toISOString(),
        cooldown_until: cooldownUntil,
        reason,
      },
    ]);
    if (error) {
      console.warn('[AccountLifecycle] failed to record deletion:', error.message);
      return null;
    }
    cooldownCache.delete(clean);
    return cooldownUntil;
  } catch (err: any) {
    console.warn('[AccountLifecycle] record deletion exception:', err?.message);
    return null;
  }
}

/**
 * Remove the learner-facing mirror rows for a deleted account.
 * auth.users-owned tables cascade automatically when the auth user is
 * deleted; `learner_accounts` is a TEXT-keyed mirror with no FK, so it is
 * deleted explicitly here.
 */
export async function purgeLearnerAccountData(
  userId: string,
  email?: string | null
): Promise<void> {
  if (!supabaseServer) return;
  try {
    let query;
    if (email) {
      // `id` stores the Supabase user id as text; also match on email so a
      // stale/mismatched id still removes the row.
      const { data: byEmail } = await supabaseServer
        .from('learner_accounts')
        .select('id')
        .eq('email', normalizeEmail(email))
        .limit(5);
      const ids = new Set<string>([userId]);
      for (const row of byEmail || []) if (row?.id) ids.add(String(row.id));
      query = supabaseServer
        .from('learner_accounts')
        .delete()
        .in('id', [...ids]);
    } else {
      query = supabaseServer.from('learner_accounts').delete().eq('id', userId);
    }
    const { error } = await query;
    if (error) console.warn('[AccountLifecycle] learner_accounts purge failed:', error.message);
  } catch (err: any) {
    console.warn('[AccountLifecycle] learner_accounts purge exception:', err?.message);
  }
}

/**
 * Permanently delete the Supabase auth user (cascades to auth-owned tables).
 * Requires the service-role key; returns false when it is not configured.
 */
export async function deleteSupabaseAuthUser(userId: string): Promise<boolean> {
  if (!supabaseServer || !usingServiceRole) return false;
  try {
    const { error } = await supabaseServer.auth.admin.deleteUser(userId);
    if (error) {
      console.warn('[AccountLifecycle] auth user deletion failed:', error.message);
      return false;
    }
    return true;
  } catch (err: any) {
    console.warn('[AccountLifecycle] auth user deletion exception:', err?.message);
    return false;
  }
}
