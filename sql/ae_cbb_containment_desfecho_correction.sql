-- Contenção regular: 1 vez no Desfecho da rodada sem Comprometimento.
-- Contenção de correção: botão manual autorizado por chave vinculada em qualquer fase.
-- Aplica patch somente sobre a versão conhecida; não substitui a função inteira e preserva sua ACL.
DO $ae_containment$
DECLARE
 v_source text;
 v_old text := $old$
  IF p_action='contain' THEN
   IF phase<>'desfecho' OR coalesce((combat->>'committedUsed')::boolean,false) THEN
    RAISE EXCEPTION 'Contenção apenas no Desfecho de rodada sem comprometimento.';END IF;
   IF p_exposure='defensiva' AND coalesce((combat->>'pressureHits')::integer,0)>0
    THEN RAISE EXCEPTION 'Enquanto Pressionado, não reduza Exposição Defensiva.';END IF;
   exposure_level=greatest(0,exposure_level-1);
$old$;
 v_new text := $new$
  IF p_action IN ('contain','containCorrection') THEN
   IF exposure_level=0 THEN RAISE EXCEPTION 'A Exposição selecionada já está em zero.';END IF;
   IF p_action='contain' THEN
    IF phase<>'desfecho' OR coalesce((combat->>'committedUsed')::boolean,false) THEN
     RAISE EXCEPTION 'Contenção regular apenas no Desfecho de rodada sem comprometimento.';END IF;
    IF coalesce((combat#>>'{cbb,containmentScene}')::integer,0)=scene_num
       AND coalesce((combat#>>'{cbb,containmentRound}')::integer,0)=round_num THEN
     RAISE EXCEPTION 'Uma Contenção regular já foi utilizada nesta rodada.';END IF;
    IF p_exposure='defensiva' AND (
       coalesce((combat->>'pressureHits')::integer,0)>0
       OR coalesce((combat#>>'{cbb,pressured}')::boolean,false)) THEN
     RAISE EXCEPTION 'Enquanto Pressionado, não reduza Exposição Defensiva.';END IF;
    combat=jsonb_set(combat,'{cbb,containmentScene}',to_jsonb(scene_num),true);
    combat=jsonb_set(combat,'{cbb,containmentRound}',to_jsonb(round_num),true);
    v_result=jsonb_build_object('containment','regular','exposure',p_exposure);
   ELSE
    -- A correção é intencional e registrada sem consumir a Contenção da rodada.
    combat=jsonb_set(combat,'{cbb,manualContainCorrections}',
     to_jsonb(least(9999,coalesce((combat#>>'{cbb,manualContainCorrections}')::integer,0)+1)),true);
    v_result=jsonb_build_object('containment','correction','exposure',p_exposure);
   END IF;
   exposure_level=exposure_level-1;
$new$;
BEGIN
 SELECT pg_get_functiondef(p.oid) INTO v_source
 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='public' AND p.proname='ae_cbb_action'
   AND pg_get_function_identity_arguments(p.oid) LIKE 'p_sheet_id text, p_action text%'
 LIMIT 1;
 IF v_source IS NULL THEN RAISE EXCEPTION 'ae_cbb_action ausente.';END IF;
 IF position('containCorrection' IN v_source)>0 THEN RETURN; END IF;
 IF position(v_old IN v_source)=0 THEN
  RAISE EXCEPTION 'ae_cbb_action inesperada: verifique a versão antes de instalar Contenção.';
 END IF;
 IF position($signature$'expose','contain','commit'$signature$ IN v_source)=0 THEN
  RAISE EXCEPTION 'A lista de ações não corresponde à versão esperada.';
 END IF;
 v_source=replace(v_source,$signature$'expose','contain','commit'$signature$,
   $signature_new$'expose','contain','containCorrection','commit'$signature_new$);
 v_source=replace(v_source,v_old,v_new);
 EXECUTE v_source;
END $ae_containment$;

-- O patch mantém a assinatura e as permissões anteriores; não expõe função ao público.
REVOKE EXECUTE ON FUNCTION public.ae_cbb_action(text,text,integer,text,integer,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ae_cbb_action(text,text,integer,text,integer,text) TO authenticated;
