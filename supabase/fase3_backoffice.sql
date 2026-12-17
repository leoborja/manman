-- Mànmàn 慢慢 — Fase 3: o backoffice das cartas (admin.html).
--
-- Rodar no SQL Editor do projeto. Seguro rodar mais de uma vez.
-- Não muda nada para quem estuda: a leitura de cards continua aberta, e quem não está
-- na tabela `admins` continua sem poder gravar uma carta.
--
-- O que muda é de onde vem a verdade. Até aqui o seed/seed_cards.json era a fonte e o
-- banco a cópia. Com o backoffice, uma carta pode ser editada direto no banco — então o
-- seed.py passa a recusar subir o JSON enquanto houver edição do backoffice que o JSON
-- ainda não trouxe (tools/puxa_cartas.py traz). Ver "Backoffice" no CLAUDE.md.

-- ─── Quem pode editar ─────────────────────────────────────────────────────
-- Sem policy nenhuma: só o SQL Editor e a service key mexem aqui. Ninguém se promove
-- sozinho pelo app.
create table if not exists admins (
  user_id uuid primary key references auth.users on delete cascade,
  nome text,
  created_at timestamptz default now()
);
alter table admins enable row level security;

-- Os e-mails NÃO vão neste arquivo: o repositório é público. Para dar acesso, rode no
-- SQL Editor (a pessoa precisa já ter conta no app):
--
-- insert into admins (user_id, nome)
-- select id, 'Henrique' from auth.users where email = '<e-mail da pessoa>'
-- on conflict (user_id) do nothing returning *;

create or replace function sou_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from admins where user_id = auth.uid());
$$;
revoke all on function sou_admin() from public, anon;
grant execute on function sou_admin() to authenticated;

-- ─── Quem editou e quando ─────────────────────────────────────────────────
alter table cards add column if not exists editado_em timestamptz;
alter table cards add column if not exists editado_por uuid references auth.users on delete set null;

-- Só a edição de gente logada marca a carta. O seed.py e os scripts de áudio usam a
-- service key, que não tem auth.uid(): assim rodar o seed não faz o deck inteiro
-- parecer "editado agora", e o editado_em continua dizendo o que veio do backoffice.
create or replace function cards_marcar_edicao() returns trigger
language plpgsql as $$
begin
  if auth.uid() is not null then
    new.editado_em := now();
    new.editado_por := auth.uid();
  end if;
  return new;
end $$;
drop trigger if exists cards_marcar_edicao on cards;
create trigger cards_marcar_edicao before insert or update on cards
  for each row execute function cards_marcar_edicao();

-- ─── Histórico ────────────────────────────────────────────────────────────
-- Toda mudança feita pelo backoffice, com o antes e o depois. É o que permite ver o que
-- o professor mudou e desfazer à mão um engano.
create table if not exists cards_historico (
  id bigserial primary key,
  card_id text not null,
  quando timestamptz not null default now(),
  quem uuid references auth.users on delete set null,
  acao text not null check (acao in ('criou', 'editou')),
  antes jsonb,
  depois jsonb not null
);
create index if not exists cards_historico_card on cards_historico (card_id, quando desc);
alter table cards_historico enable row level security;
drop policy if exists cards_historico_ler on cards_historico;
create policy cards_historico_ler on cards_historico for select to authenticated using (sou_admin());
grant select on cards_historico to authenticated;
revoke all on cards_historico from anon;

create or replace function cards_registrar() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if tg_op = 'INSERT' then
    insert into cards_historico (card_id, quem, acao, antes, depois)
    values (new.id, auth.uid(), 'criou', null, to_jsonb(new));
  elsif to_jsonb(old) - 'editado_em' - 'editado_por' is distinct from to_jsonb(new) - 'editado_em' - 'editado_por' then
    insert into cards_historico (card_id, quem, acao, antes, depois)
    values (new.id, auth.uid(), 'editou', to_jsonb(old), to_jsonb(new));
  end if;
  return new;
end $$;
drop trigger if exists cards_registrar on cards;
create trigger cards_registrar after insert or update on cards
  for each row execute function cards_registrar();

-- ─── A escrita ────────────────────────────────────────────────────────────
-- Inserir e editar, só admin. Apagar ninguém apaga: tirar do app é deleted = true, que
-- mantém o progresso de quem estudava a carta e o registro de que ela existiu.
drop policy if exists cards_admin_criar on cards;
drop policy if exists cards_admin_editar on cards;
create policy cards_admin_criar on cards for insert to authenticated with check (sou_admin());
create policy cards_admin_editar on cards for update to authenticated using (sou_admin()) with check (sou_admin());
grant insert, update on cards to authenticated;

-- Os nomes de quem editou, para o backoffice mostrar "Henrique" e não um uuid.
create or replace function admins_nomes() returns table (user_id uuid, nome text)
language sql stable security definer set search_path = public as $$
  select a.user_id, coalesce(a.nome, p.nome, '?') from admins a left join profiles p on p.id = a.user_id
  where sou_admin();
$$;
revoke all on function admins_nomes() from public, anon;
grant execute on function admins_nomes() to authenticated;

-- Conferir depois de rodar:
-- select policyname, cmd from pg_policies where tablename in ('cards', 'cards_historico');
-- select * from admins;
