-- Garante perfil para usuários criados antes do trigger existir
-- (ex.: conta criada no painel do Supabase antes da migration inicial).
insert into public.profiles (id, full_name)
select u.id, coalesce(u.raw_user_meta_data ->> 'full_name', '')
from auth.users u
on conflict (id) do nothing;

-- Permite ao próprio usuário criar o seu perfil, caso ainda não exista.
create policy "perfil: dono cria" on public.profiles
  for insert to authenticated with check (id = (select auth.uid()));
