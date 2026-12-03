-- manifest: TurboCRM — manual de atendimento da loja (seções em texto, por empresa), lido na página /app/manual; seção marcada `so_gestor` só aparece para gestor
--
-- O conteúdo é da EMPRESA (nasce da análise das conversas dela), então mora no
-- banco e não no código: o repositório é público. Leitura: membros da empresa
-- (RLS), e a seção `so_gestor` exige papel `manager`+. Escrita: só pelo dono da
-- instalação, com SQL — nenhuma rota grava aqui.

create table if not exists public.turbocrm_manual_secoes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9-]{1,60}$'),
  ordem integer not null default 0,
  titulo text not null check (length(titulo) between 1 and 120),
  resumo text check (resumo is null or length(resumo) <= 400),
  corpo text not null check (length(corpo) <= 40000),
  so_gestor boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, slug)
);

alter table public.turbocrm_manual_secoes enable row level security;
drop policy if exists "tenant_isolation_turbocrm_manual_secoes_all" on public.turbocrm_manual_secoes;
create policy "tenant_isolation_turbocrm_manual_secoes_all" on public.turbocrm_manual_secoes
  for select using (
    organization_id in (select public.fn_user_org_ids())
    and (not so_gestor or public.fn_user_role_in(organization_id) >= 3)
  );

revoke insert, update, delete, truncate on public.turbocrm_manual_secoes from anon, authenticated;
revoke all on public.turbocrm_manual_secoes from anon;
