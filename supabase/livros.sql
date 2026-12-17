-- Mànmàn 慢慢 — Os livros do curso.
--
-- Rodar no SQL Editor do projeto, depois do fase3_backoffice.sql (usa o sou_admin()).
-- Seguro rodar mais de uma vez.
--
-- O capítulo de uma carta mora no `fonte`. O Livro 1 é `cap3`, sem prefixo, como sempre
-- foi — nenhuma carta, teoria, folha ou história muda. Livro novo leva o id na frente:
-- `npcr2-cap3`. Esta tabela só dá nome e ordem a cada id: é o que o app mostra no
-- seletor de livro e no rótulo "Livro 2 · Cap. 3". Livro novo se cadastra pelo
-- backoffice (aba Livros), sem código.

create table if not exists livros (
  id text primary key check (id ~ '^[a-z0-9]{2,20}$'),
  nome text not null check (length(nome) between 1 and 80),
  sigla text not null check (length(sigla) between 1 and 20),
  ordem int not null default 1,
  created_at timestamptz default now()
);

insert into livros (id, nome, sigla, ordem)
values ('npcr1', 'New Practical Chinese Reader 1', 'Livro 1', 1)
on conflict (id) do nothing;

alter table livros enable row level security;
drop policy if exists livros_ler on livros;
drop policy if exists livros_admin_criar on livros;
drop policy if exists livros_admin_editar on livros;
create policy livros_ler on livros for select using (true);
create policy livros_admin_criar on livros for insert to authenticated with check (sou_admin());
create policy livros_admin_editar on livros for update to authenticated using (sou_admin()) with check (sou_admin());
grant select on livros to anon, authenticated;
grant insert, update on livros to authenticated;
-- O id não muda depois de criado: ele está no `fonte` das cartas.
revoke update on livros from authenticated;
grant update (nome, sigla, ordem) on livros to authenticated;
