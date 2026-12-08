import { useEffect, useState } from 'react';
import { useAuth } from './auth';
import { supabase } from './supabase';

/**
 * Premium rules: everyone can SEE everything; paid actions need premium.
 * Keep this false until payment works (planned Jan 2027): with it off, the lock and crown are visible
 * but nothing is blocked, so early users are never stuck. Premium itself is set only by an admin
 * (see the guard trigger in the database), never by the app.
 */
export const PREMIUM_ENFORCED = false;

export const PRICES = { user: '₹999 / year', business: '₹9,999 / year' } as const;

export function usePremium(): { premium: boolean; ready: boolean } {
  const { userId } = useAuth();
  const [state, setState] = useState({ premium: false, ready: false });
  useEffect(() => {
    if (!userId) return;
    supabase.from('profiles').select('is_premium').eq('id', userId).single()
      .then(({ data }) => setState({ premium: !!data?.is_premium, ready: true }));
  }, [userId]);
  return state;
}

/** True when this action should be sent to the Premium page instead of running. */
export const needsPremium = (premium: boolean) => PREMIUM_ENFORCED && !premium;
