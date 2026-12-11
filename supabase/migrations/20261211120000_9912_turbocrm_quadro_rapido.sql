-- manifest: TurboCRM — a regra de leitura de cards e tarefas pergunta a permissão uma vez por consulta, e não uma vez por linha: o quadro com mil cards deixava de abrir por tempo esgotado

-- fn_can_view_lead custa ~1 ms por chamada. Perguntada card a card, o quadro de
-- mil cards levava de 1 a 2 s de CPU e, com várias pessoas, passava do
-- statement_timeout (57014). Aqui ela é perguntada uma vez por organização, para
-- os três donos possíveis: outra pessoa, ninguém e quem pergunta. Quem enxerga o
-- quê continua decidido pela mesma função.
alter policy "crm_leads_select" on public.crm_leads using (
  (select public.fn_is_platform_admin())
  or organization_id in (
    select o from public.fn_user_org_ids() o
     where public.fn_can_view_lead(o, '00000000-0000-0000-0000-000000000000'::uuid))
  or (owner_user_id is null and organization_id in (
    select o from public.fn_user_org_ids() o where public.fn_can_view_lead(o, null)))
  or (owner_user_id = (select auth.uid()) and organization_id in (
    select o from public.fn_user_org_ids() o where public.fn_can_view_lead(o, auth.uid())))
);

-- A mesma regra de antes, com a pergunta barata (uma por consulta) na frente.
alter policy "crm_tasks_select" on public.crm_tasks using (
  organization_id in (
    select o from public.fn_user_org_ids() o where public.fn_colegas_podem_mexer_na_agenda(o))
  or public.fn_can_view_task(organization_id, assigned_to, created_by)
);

-- "for all" também vale na leitura, e o Postgres pode avaliá-la antes da outra.
alter policy "crm_tasks_write" on public.crm_tasks using (
  (select public.fn_is_platform_admin_full())
  or organization_id in (
    select o from public.fn_user_org_ids() o
     where public.fn_role_at_least(o, 'agent')
       and (public.fn_role_at_least(o, 'manager') or public.fn_colegas_podem_mexer_na_agenda(o)))
  or (organization_id in (
        select o from public.fn_user_org_ids() o where public.fn_role_at_least(o, 'agent'))
      and public.fn_can_view_task(organization_id, assigned_to, created_by))
);
