-- Versão web da Roleta no projeto Yggdrasil, schema próprio.
-- Depois de rodar, exponha "roleta" em Data API > Exposed schemas.
-- O login é o do Yggdrasil (um só para todos os apps); cada pessoa só acessa as próprias linhas.

create schema if not exists roleta;
comment on schema roleta is 'Roleta de Itens: versão web. O app de Windows guarda tudo no computador';

create table roleta.configuracoes (
  usuario_id uuid primary key default auth.uid() references auth.users on delete cascade,
  chance_itens smallint not null default 50 check (chance_itens between 0 and 100),
  atualizado_em timestamptz not null default now()
);

create table roleta.itens (
  usuario_id uuid not null default auth.uid() references auth.users on delete cascade,
  nome text not null check (char_length(btrim(nome)) between 1 and 100),
  quantidade integer not null check (quantidade >= 0),
  ordem integer not null,
  primary key (usuario_id, nome)
);
comment on column roleta.itens.quantidade is 'Zero nos segmentos "Nenhum item", que são os de não ganhar nada';

create table roleta.sorteios (
  id bigint generated always as identity primary key,
  usuario_id uuid not null default auth.uid() references auth.users on delete cascade,
  resultado text not null check (char_length(resultado) between 1 and 100),
  ganhou boolean not null,
  sorteado_em timestamptz not null default now()
);
create index sorteios_recentes on roleta.sorteios (usuario_id, sorteado_em desc);

alter table roleta.configuracoes enable row level security;
alter table roleta.itens enable row level security;
alter table roleta.sorteios enable row level security;

create policy "Cada um com a sua configuração" on roleta.configuracoes for all to authenticated
  using (usuario_id = (select auth.uid())) with check (usuario_id = (select auth.uid()));
create policy "Cada um com os seus itens" on roleta.itens for all to authenticated
  using (usuario_id = (select auth.uid())) with check (usuario_id = (select auth.uid()));
create policy "Cada um com os seus sorteios" on roleta.sorteios for all to authenticated
  using (usuario_id = (select auth.uid())) with check (usuario_id = (select auth.uid()));

-- Grava a roleta inteira de uma vez: ou tudo entra, ou nada muda.
create function roleta.salvar(p_chance integer, p_itens jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if jsonb_array_length(p_itens) > 500 then
    raise exception 'A roleta aceita até 500 itens';
  end if;
  insert into roleta.configuracoes (chance_itens) values (p_chance)
    on conflict (usuario_id) do update set chance_itens = excluded.chance_itens, atualizado_em = now();
  delete from roleta.itens where usuario_id = (select auth.uid());
  insert into roleta.itens (nome, quantidade, ordem)
    select i ->> 'nome', (i ->> 'quantidade')::integer, n
    from jsonb_array_elements(p_itens) with ordinality as t (i, n);
end;
$$;

grant usage on schema roleta to authenticated;
grant select, insert, update, delete on roleta.configuracoes, roleta.itens, roleta.sorteios to authenticated;
revoke all on function roleta.salvar(integer, jsonb) from public;
grant execute on function roleta.salvar(integer, jsonb) to authenticated;
