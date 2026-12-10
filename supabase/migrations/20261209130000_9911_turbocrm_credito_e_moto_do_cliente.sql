-- manifest: TurboCRM — crédito (aprovado/negativado, com a data) e moto de interesse são do contato: o banco anota o crédito quando o card entra em aprovado/recusado e mantém a moto igual no contato e no card, para os filtros do quadro

-- A situação é do CLIENTE (contacts.custom_fields.situacao_credito), não do card:
-- continua valendo depois que o negócio fecha ou muda de etapa.
create or replace function public.fn_turbocrm_credito_do_cliente()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_slug text;
  v_situacao text;
begin
  if new.contact_id is null then
    return new;
  end if;
  if tg_op = 'UPDATE'
     and new.stage_id is not distinct from old.stage_id
     and new.lost_reason is not distinct from old.lost_reason then
    return new;
  end if;

  select slug into v_slug from public.crm_stages where id = new.stage_id;
  v_situacao := case
    when v_slug in ('aprovado', 'aprovados') then 'aprovado'
    when v_slug in ('recusado', 'recusados', 'negativado', 'negativados') then 'negativado'
    when new.status = 'lost' and new.lost_reason ~* 'cr[eé]dito.*(reprov|recus|negad)' then 'negativado'
  end;
  if v_situacao is null then
    return new;
  end if;

  update public.contacts
     set custom_fields = coalesce(custom_fields, '{}'::jsonb) || jsonb_build_object('situacao_credito', v_situacao)
   where id = new.contact_id
     and organization_id = new.organization_id
     and not is_anonymized
     and custom_fields->>'situacao_credito' is distinct from v_situacao;
  return new;
end;
$$;

revoke execute on function public.fn_turbocrm_credito_do_cliente() from public, anon, authenticated;

drop trigger if exists trg_turbocrm_credito_do_cliente on public.crm_leads;
create trigger trg_turbocrm_credito_do_cliente
  after insert or update of stage_id, lost_reason on public.crm_leads
  for each row execute function public.fn_turbocrm_credito_do_cliente();

-- QUANDO o crédito foi decidido: é por esta data que o quadro filtra "aprovados em
-- novembro". Vale para a etapa, para a ficha e para qualquer outra escrita.
create or replace function public.fn_turbocrm_data_do_credito()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if coalesce(new.custom_fields->>'situacao_credito', '') = '' then
    new.custom_fields := new.custom_fields - 'situacao_credito_em';
  elsif new.custom_fields->>'situacao_credito_em' is not distinct from old.custom_fields->>'situacao_credito_em' then
    new.custom_fields := new.custom_fields || jsonb_build_object('situacao_credito_em', now());
  end if;
  return new;
end;
$$;
revoke execute on function public.fn_turbocrm_data_do_credito() from public, anon, authenticated;

drop trigger if exists trg_turbocrm_data_do_credito on public.contacts;
create trigger trg_turbocrm_data_do_credito
  before update of custom_fields on public.contacts
  for each row
  when (old.custom_fields->>'situacao_credito' is distinct from new.custom_fields->>'situacao_credito')
  execute function public.fn_turbocrm_data_do_credito();

-- Quem já está nessas etapas; não mexe em situação já preenchida.
update public.contacts c
   set custom_fields = coalesce(c.custom_fields, '{}'::jsonb) || jsonb_build_object('situacao_credito', x.situacao, 'situacao_credito_em', x.quando)
  from (
    select distinct on (l.contact_id) l.contact_id, l.organization_id,
           case when s.slug in ('aprovado', 'aprovados') then 'aprovado' else 'negativado' end as situacao,
           coalesce(l.closed_at, l.stage_changed_at, l.updated_at) as quando
      from public.crm_leads l
      join public.crm_stages s on s.id = l.stage_id
     where l.contact_id is not null
       and (s.slug in ('aprovado', 'aprovados', 'recusado', 'recusados', 'negativado', 'negativados')
            or (l.status = 'lost' and l.lost_reason ~* 'cr[eé]dito.*(reprov|recus|negad)'))
     order by l.contact_id, l.updated_at desc
  ) x
 where c.id = x.contact_id
   and c.organization_id = x.organization_id
   and not c.is_anonymized
   and not (coalesce(c.custom_fields, '{}'::jsonb) ? 'situacao_credito');

-- A moto de interesse também é do CLIENTE. O card só mostra uma cópia, e só no
-- funil que declara o campo: estes dois gatilhos mantêm os dois lados iguais,
-- venha a mudança da ficha, do card ou da leitura da conversa. Não há laço: cada
-- um só escreve quando o valor do outro lado é diferente.
create or replace function public.fn_turbocrm_moto_do_cliente_para_o_card()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.crm_leads l
     set custom_fields = coalesce(l.custom_fields, '{}'::jsonb)
                         || jsonb_build_object('moto_interesse', coalesce(new.custom_fields->>'moto_interesse', ''))
    from public.crm_pipelines p
   where l.contact_id = new.id
     and l.organization_id = new.organization_id
     and l.status = 'open'
     and p.id = l.pipeline_id
     and jsonb_typeof(p.settings->'fields') = 'array'
     and p.settings->'fields' @> '[{"key": "moto_interesse"}]'::jsonb
     and coalesce(l.custom_fields->>'moto_interesse', '') in ('', coalesce(old.custom_fields->>'moto_interesse', ''))
     and coalesce(l.custom_fields->>'moto_interesse', '') <> coalesce(new.custom_fields->>'moto_interesse', '');
  return new;
end;
$$;
revoke execute on function public.fn_turbocrm_moto_do_cliente_para_o_card() from public, anon, authenticated;

drop trigger if exists trg_turbocrm_moto_do_cliente_para_o_card on public.contacts;
create trigger trg_turbocrm_moto_do_cliente_para_o_card
  after update of custom_fields on public.contacts
  for each row
  when (old.custom_fields->>'moto_interesse' is distinct from new.custom_fields->>'moto_interesse')
  execute function public.fn_turbocrm_moto_do_cliente_para_o_card();

create or replace function public.fn_turbocrm_moto_do_card_para_o_cliente()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.contact_id is null or coalesce(new.custom_fields->>'moto_interesse', '') = ''
     or (tg_op = 'UPDATE'
         and new.custom_fields->>'moto_interesse' is not distinct from old.custom_fields->>'moto_interesse') then
    return new;
  end if;
  update public.contacts
     set custom_fields = coalesce(custom_fields, '{}'::jsonb)
                         || jsonb_build_object('moto_interesse', new.custom_fields->>'moto_interesse')
   where id = new.contact_id
     and organization_id = new.organization_id
     and not is_anonymized
     and custom_fields->>'moto_interesse' is distinct from new.custom_fields->>'moto_interesse';
  return new;
end;
$$;
revoke execute on function public.fn_turbocrm_moto_do_card_para_o_cliente() from public, anon, authenticated;

drop trigger if exists trg_turbocrm_moto_do_card_para_o_cliente on public.crm_leads;
create trigger trg_turbocrm_moto_do_card_para_o_cliente
  after insert or update of custom_fields on public.crm_leads
  for each row execute function public.fn_turbocrm_moto_do_card_para_o_cliente();

notify pgrst, 'reload schema';
