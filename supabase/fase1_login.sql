-- Mànmàn 慢慢 — Fase 1 do login: perfis, amizades e legado.
-- Ver Apps/Manman/docs/login-e-turma.md.
--
-- Rodar no SQL Editor do projeto. Seguro rodar mais de uma vez.
-- NÃO mexe nas policies abertas de progress/review_log: web e iOS de hoje
-- continuam gravando por user_name como sempre. Isso é a fase 4.

-- ─── Perfil público ───────────────────────────────────────────────────────
create table if not exists profiles (
  id uuid primary key references auth.users on delete cascade,
  handle text not null unique check (handle ~ '^[a-z0-9_.]{3,20}$'),
  nome text not null check (length(nome) between 1 and 40),
  avatar_url text,
  created_at timestamptz default now()
);
alter table profiles enable row level security;
drop policy if exists profiles_ler on profiles;
drop policy if exists profiles_criar on profiles;
drop policy if exists profiles_editar on profiles;
create policy profiles_ler on profiles for select to authenticated using (true);
create policy profiles_criar on profiles for insert to authenticated with check (id = auth.uid());
create policy profiles_editar on profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- ─── Amizade com aprovação ────────────────────────────────────────────────
-- Uma linha por par. `de` pediu, `para` decide. Aceita vale para os dois.
create table if not exists amizades (
  de uuid not null references profiles on delete cascade,
  para uuid not null references profiles on delete cascade,
  status text not null default 'pendente' check (status in ('pendente', 'aceita')),
  created_at timestamptz default now(),
  primary key (de, para),
  check (de <> para)
);
-- A→B e B→A seriam dois pedidos para a mesma amizade: um só por par.
create unique index if not exists amizades_par
  on amizades (least(de, para), greatest(de, para));

alter table amizades enable row level security;
drop policy if exists amizades_ver on amizades;
drop policy if exists amizades_pedir on amizades;
drop policy if exists amizades_aceitar on amizades;
drop policy if exists amizades_desfazer on amizades;
create policy amizades_ver on amizades for select to authenticated
  using (auth.uid() in (de, para));
create policy amizades_pedir on amizades for insert to authenticated
  with check (de = auth.uid() and status = 'pendente');
create policy amizades_aceitar on amizades for update to authenticated
  using (para = auth.uid()) with check (para = auth.uid() and status = 'aceita');
-- recusar, cancelar o pedido e desfazer a amizade são o mesmo delete
create policy amizades_desfazer on amizades for delete to authenticated
  using (auth.uid() in (de, para));
-- Quem aceita só pode mexer no status, não trocar `de`/`para`.
revoke update on amizades from authenticated, anon;
grant update (status) on amizades to authenticated;

create or replace function sao_amigos(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from amizades
    where status = 'aceita'
      and ((de = a and para = b) or (de = b and para = a))
  );
$$;
revoke all on function sao_amigos(uuid, uuid) from public, anon;
grant execute on function sao_amigos(uuid, uuid) to authenticated;

-- ─── Progresso passa a ter dono do Auth ───────────────────────────────────
alter table progress   add column if not exists user_id uuid references auth.users on delete cascade;
alter table review_log add column if not exists user_id uuid references auth.users on delete cascade;
create unique index if not exists progress_user_card on progress (user_id, card_id);
create unique index if not exists review_log_user_day on review_log (user_id, day);
-- Conta nova não tem nome legado, mas user_name está na chave primária:
-- quando o cliente logado não manda user_name, ele vira o próprio uuid.
-- Os clientes de hoje (anon) sempre mandam user_name, então nada muda para eles.
alter table progress   alter column user_name set default (auth.uid())::text;
alter table review_log alter column user_name set default (auth.uid())::text;

-- ─── Os quatro de hoje não perdem o progresso ─────────────────────────────
-- O login é por e-mail e senha com a confirmação de e-mail DESLIGADA (sem SMTP
-- próprio, o Supabase só manda e-mail para quem é da organização). Então o
-- e-mail de uma conta não prova nada: qualquer um pode criar conta com o
-- e-mail de outro. A prova é um código de uso único, entregue em mãos.
--
-- Sem policy nenhuma: só a service key e o SQL Editor leem.
create table if not exists legado (
  user_name text primary key,   -- o MINÚSCULO: 'henrique', não 'Henrique'
  codigo text not null unique
);
alter table legado enable row level security;

-- Os códigos NÃO vão neste arquivo: o repositório é público. Rode no SQL
-- Editor, anote o resultado e mande cada código só para a pessoa dele:
--
-- insert into legado (user_name, codigo)
-- select n, upper(encode(extensions.gen_random_bytes(5), 'hex'))
-- from unnest(array['henrique', 'leo', 'david', 'fraga']) as n
-- on conflict (user_name) do nothing
-- returning *;

-- Chamada pelo app depois do primeiro login, com o código que a pessoa digitou.
-- Devolve o nome reivindicado, ou null se o código não existe.
create or replace function reivindicar_legado(p_codigo text) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_nome text;
begin
  if auth.uid() is null then return null; end if;

  delete from legado
  where codigo = upper(trim(p_codigo))
  returning user_name into v_nome;
  if v_nome is null then return null; end if;

  update progress   set user_id = auth.uid() where user_name = v_nome and user_id is null;
  update review_log set user_id = auth.uid() where user_name = v_nome and user_id is null;
  return v_nome;
end;
$$;
revoke all on function reivindicar_legado(text) from public, anon;
grant execute on function reivindicar_legado(text) to authenticated;
