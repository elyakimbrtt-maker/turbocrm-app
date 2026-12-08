-- manifest: TurboCRM — bucket user-avatars (leitura pública, PNG/JPG até 512 KB) para a foto de perfil que a própria pessoa envia
--
-- Sem policy de escrita: quem grava é a rota /api/v1/me/avatar, com service_role,
-- na pasta do id de quem está logado.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('user-avatars', 'user-avatars', true, 524288, array['image/png', 'image/jpeg'])
on conflict (id) do update
  set public             = excluded.public,
      file_size_limit    = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
