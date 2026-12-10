-- manifest: TurboCRM — catalog_products.especificacoes: ficha técnica do produto (lista ordenada de rótulo e valor), para a tela, o envio pela conversa e a busca da IA

alter table public.catalog_products
  add column if not exists especificacoes jsonb not null default '[]'::jsonb;

alter table public.catalog_products
  drop constraint if exists catalog_products_especificacoes_lista;
alter table public.catalog_products
  add constraint catalog_products_especificacoes_lista
  check (jsonb_typeof(especificacoes) = 'array');

notify pgrst, 'reload schema';
