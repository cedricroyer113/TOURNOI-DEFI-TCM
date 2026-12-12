-- Tested in DEV. Check duplicate challenge IDs before deployment.
BEGIN;
CREATE INDEX push_subscriptions_player_id_idx ON public.push_subscriptions(player_id);
CREATE UNIQUE INDEX matches_one_per_challenge_idx ON public.matches ((data->>'challengeId')) WHERE nullif(data->>'challengeId','') IS NOT NULL;
COMMIT;
