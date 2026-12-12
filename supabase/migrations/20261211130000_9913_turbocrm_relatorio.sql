-- manifest: TurboCRM — relatório por consultor: leads recebidos, conversas respondidas, tempo de resposta, crédito, vendas e funil numa janela, para o card do Início e para a tela Relatórios

-- `p_user` nulo soma todos os atendentes. `security definer` + só `service_role`:
-- quem chama é a rota, que tira a empresa da SESSÃO e só deixa o gestor pedir outra pessoa.
--
-- Quem respondeu: quem enviou pelo CRM; resposta pelo celular da loja não traz a
-- pessoa, então conta para o dono da conversa, a partir de quando ele a assumiu.
-- O tempo vai da primeira mensagem do cliente sem resposta até a resposta seguinte.
create or replace function public.fn_turbocrm_relatorio(
  p_org uuid,
  p_user uuid,
  p_de timestamptz,
  p_ate timestamptz,
  p_tz text
)
returns jsonb
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $fn$
  with membros as (
    select uo.user_id as uid
      from public.user_organizations uo
     where uo.organization_id = p_org
       and uo.revoked_at is null
       and uo.role = 'agent'
       and (p_user is null or uo.user_id = p_user)
  ),
  falas as (
    select m.id, m.conversation_id, m.direction, m.sent_at, m.sent_via, m.sent_by_user_id,
           c.assigned_to_user_id as dono, c.assigned_at as dono_desde,
           m.direction = 'inbound'
             and lag(m.direction) over w is distinct from 'inbound' as abre,
           lag(m.direction) over w = 'inbound' as responde
      from public.messages m
      join public.conversations c on c.id = m.conversation_id and c.organization_id = p_org
     where m.organization_id = p_org
       and not c.is_group
       -- Sete dias antes da janela: a espera pode ter começado na semana anterior.
       and m.sent_at >= p_de - interval '7 days'
       and m.sent_at < p_ate
    window w as (partition by m.conversation_id order by m.sent_at, m.id)
  ),
  esperas as (
    select f.*,
           max(f.sent_at) filter (where f.abre)
             over (partition by f.conversation_id order by f.sent_at, f.id) as desde,
           coalesce(f.sent_by_user_id,
                    case when f.sent_via = 'external_device' and f.sent_at >= f.dono_desde then f.dono end) as uid
      from falas f
  ),
  saidas as (
    select e.uid, e.conversation_id,
           (e.sent_at at time zone p_tz)::date as dia,
           case when e.responde then extract(epoch from e.sent_at - e.desde) end as espera
      from esperas e
     where e.direction = 'outbound'
       and e.sent_via in ('user', 'crm', 'external_device')
       and e.sent_at >= p_de
       and e.uid in (select uid from membros)
  ),
  recebidos as (
    select l.owner_user_id as uid, (coalesce(l.assigned_at, l.created_at) at time zone p_tz)::date as dia
      from public.crm_leads l
     where l.organization_id = p_org
       and l.owner_user_id in (select uid from membros)
       and coalesce(l.assigned_at, l.created_at) >= p_de
       and coalesce(l.assigned_at, l.created_at) < p_ate
  ),
  fechados as (
    select l.owner_user_id as uid, l.status, coalesce(l.value_cents, 0) as valor,
           (l.closed_at at time zone p_tz)::date as dia
      from public.crm_leads l
     where l.organization_id = p_org
       and l.owner_user_id in (select uid from membros)
       and l.status in ('won', 'lost')
       and l.closed_at >= p_de and l.closed_at < p_ate
  ),
  credito as (
    select d.uid, d.situacao
      from (
        select coalesce(
                 (select l.owner_user_id
                    from public.crm_leads l
                   where l.organization_id = p_org and l.contact_id = c.id and l.owner_user_id is not null
                   order by l.updated_at desc
                   limit 1),
                 c.carteira_user_id) as uid,
               c.custom_fields->>'situacao_credito' as situacao
          from public.contacts c
         where c.organization_id = p_org
           and c.is_merged_into is null
           and not c.is_anonymized
           and c.custom_fields->>'situacao_credito' in ('aprovado', 'negativado')
           and (c.custom_fields->>'situacao_credito_em')::timestamptz >= p_de
           and (c.custom_fields->>'situacao_credito_em')::timestamptz < p_ate
      ) d
     where d.uid in (select uid from membros)
  ),
  aguardando as (
    select c.assigned_to_user_id as uid
      from public.conversations c
     where c.organization_id = p_org
       and not c.is_group
       and c.assigned_to_user_id in (select uid from membros)
       and c.status not in ('closed', 'archived', 'resolved')
       and c.last_inbound_at > coalesce(c.last_outbound_at, '-infinity'::timestamptz)
  ),
  -- Cada linha é uma pessoa; a de `uid` nulo é a soma de todas.
  grupos as (
    select uid from membros union all select null
  ),
  linhas as (
    select g.uid, jsonb_build_object(
             'leads', (select count(*) from recebidos r where g.uid is null or r.uid = g.uid),
             'aguardando', (select count(*) from aguardando a where g.uid is null or a.uid = g.uid),
             'conversas', s.conversas,
             'respostas', s.respostas,
             'espera_seg', s.espera,
             'aprovados', (select count(*) from credito c where c.situacao = 'aprovado' and (g.uid is null or c.uid = g.uid)),
             'negados', (select count(*) from credito c where c.situacao = 'negativado' and (g.uid is null or c.uid = g.uid)),
             'vendas', f.vendas,
             'valor_cents', f.valor,
             'perdidos', f.perdidos
           ) as numeros
      from grupos g
      cross join lateral (
        select count(distinct x.conversation_id) as conversas,
               count(x.espera) as respostas,
               round((percentile_cont(0.5) within group (order by x.espera))::numeric) as espera
          from saidas x
         where g.uid is null or x.uid = g.uid
      ) s
      cross join lateral (
        select count(*) filter (where x.status = 'won') as vendas,
               coalesce(sum(x.valor) filter (where x.status = 'won'), 0) as valor,
               count(*) filter (where x.status = 'lost') as perdidos
          from fechados x
         where g.uid is null or x.uid = g.uid
      ) f
  )
  select jsonb_build_object(
    'resumo', (select numeros from linhas where uid is null),
    'consultores', coalesce((
      select jsonb_agg(jsonb_build_object('user_id', uid) || numeros) from linhas where uid is not null
    ), '[]'::jsonb),
    'dias', coalesce((
      select jsonb_agg(jsonb_build_object(
               'dia', d.dia,
               'leads', (select count(*) from recebidos r where r.dia = d.dia),
               'vendas', (select count(*) from fechados f where f.dia = d.dia and f.status = 'won'),
               'conversas', s.conversas,
               'espera_seg', s.espera
             ) order by d.dia)
        from (
          select dia from saidas union select dia from recebidos union select dia from fechados
        ) d
        cross join lateral (
          select count(distinct x.conversation_id) as conversas,
                 round((percentile_cont(0.5) within group (order by x.espera))::numeric) as espera
            from saidas x
           where x.dia = d.dia
        ) s
    ), '[]'::jsonb),
    -- Até 5 min, até 30 min, até 1 h, até 4 h, mais de 4 h.
    'faixas', (
      select jsonb_build_array(
               count(*) filter (where espera <= 300),
               count(*) filter (where espera > 300 and espera <= 1800),
               count(*) filter (where espera > 1800 and espera <= 3600),
               count(*) filter (where espera > 3600 and espera <= 14400),
               count(*) filter (where espera > 14400))
        from saidas
    ),
    'horas', coalesce((
      select jsonb_agg(jsonb_build_object('hora', h.hora, 'mensagens', h.n) order by h.hora)
        from (
          select extract(hour from f.sent_at at time zone p_tz)::int as hora, count(*) as n
            from falas f
           where f.direction = 'inbound'
             and f.sent_at >= p_de
             and f.dono in (select uid from membros)
           group by 1
        ) h
    ), '[]'::jsonb),
    'etapas', coalesce((
      select jsonb_agg(jsonb_build_object('nome', e.name, 'n', e.n) order by e.position)
        from (
          select s.name, min(s.position) as position, count(*) as n
            from public.crm_leads l
            join public.crm_stages s on s.id = l.stage_id
            join public.crm_pipelines p on p.id = l.pipeline_id and not coalesce(p.is_archived, false)
           where l.organization_id = p_org
             and l.status = 'open'
             and l.owner_user_id in (select uid from membros)
           group by s.name
        ) e
    ), '[]'::jsonb)
  );
$fn$;

revoke execute on function public.fn_turbocrm_relatorio(uuid, uuid, timestamptz, timestamptz, text) from public, anon, authenticated;
grant execute on function public.fn_turbocrm_relatorio(uuid, uuid, timestamptz, timestamptz, text) to service_role;
