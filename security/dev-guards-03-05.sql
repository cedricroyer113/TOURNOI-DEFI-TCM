-- DEV only; review before production.
BEGIN;
CREATE OR REPLACE FUNCTION tcm_private.match_identity_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$ BEGIN IF public.is_admin() THEN RETURN NEW; END IF; IF NEW.id IS DISTINCT FROM OLD.id OR NEW.data->'playerA' IS DISTINCT FROM OLD.data->'playerA' OR NEW.data->'playerB' IS DISTINCT FROM OLD.data->'playerB' OR NEW.data->'challengeId' IS DISTINCT FROM OLD.data->'challengeId' OR NEW.data->'sessionId' IS DISTINCT FROM OLD.data->'sessionId' THEN RAISE EXCEPTION 'Identité du match immuable' USING ERRCODE='42501'; END IF; IF NEW.data->>'status'='result_pending' AND (OLD.data->>'status' IS DISTINCT FROM 'result_pending' OR NEW.data->'score' IS DISTINCT FROM OLD.data->'score' OR NEW.data->'enteredBy' IS DISTINCT FROM OLD.data->'enteredBy') AND NEW.data->>'enteredBy' IS DISTINCT FROM public.my_player_id() THEN RAISE EXCEPTION 'Auteur du score incorrect' USING ERRCODE='42501'; END IF; IF NEW.data->>'status'='validated' AND (OLD.data->>'enteredBy' IS NULL OR OLD.data->>'enteredBy' NOT IN (OLD.data->>'playerA',OLD.data->>'playerB') OR NEW.data->'enteredBy' IS DISTINCT FROM OLD.data->'enteredBy' OR NEW.data->'winnerId' IS DISTINCT FROM OLD.data->'winnerId') THEN RAISE EXCEPTION 'Validation incohérente' USING ERRCODE='42501'; END IF; RETURN NEW; END $function$
;
CREATE TRIGGER match_identity_guard BEFORE UPDATE ON public.matches FOR EACH ROW EXECUTE FUNCTION tcm_private.match_identity_guard();

CREATE OR REPLACE FUNCTION tcm_private.message_channel_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$ BEGIN IF NEW.channel IS DISTINCT FROM OLD.channel THEN RAISE EXCEPTION 'Canal immuable' USING ERRCODE='42501'; END IF; RETURN NEW; END $function$
;
CREATE TRIGGER message_channel_guard BEFORE UPDATE ON public.messages FOR EACH ROW EXECUTE FUNCTION tcm_private.message_channel_guard();

CREATE OR REPLACE FUNCTION tcm_private.notification_content_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$ BEGIN IF NEW.id IS DISTINCT FROM OLD.id OR NEW.created_at IS DISTINCT FROM OLD.created_at OR (NEW.data-'read') IS DISTINCT FROM (OLD.data-'read') THEN RAISE EXCEPTION 'Contenu de notification immuable' USING ERRCODE='42501'; END IF; RETURN NEW; END $function$
;
CREATE TRIGGER notification_content_guard BEFORE UPDATE ON public.notifications FOR EACH ROW EXECUTE FUNCTION tcm_private.notification_content_guard();
REVOKE ALL ON FUNCTION tcm_private.match_identity_guard(),tcm_private.notification_content_guard(),tcm_private.message_channel_guard() FROM PUBLIC,anon,authenticated;
COMMIT;
