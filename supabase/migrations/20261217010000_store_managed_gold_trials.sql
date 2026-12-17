-- New trials require store verification. Keep existing grants and their original
-- expiry intact, including during rollout to clients that still call the old RPC.
revoke execute on function public.claim_movo_trial(text) from public, anon, authenticated;
