-- Solaira Hub · esquema base v1 (pronto para reaplicar no projeto novo)
create type papel as enum ('pendente','equipe','financeiro','admin','telao');

create table perfis (
  id uuid primary key references auth.users(id) on delete cascade,
  nome text not null default '',
  email text,
  papel papel not null default 'pendente',
  cor text default '#F2994A',
  funcao text,
  turno_inicio time default '09:00',
  turno_fim time default '18:00',
  turno_dias int[] default '{1,2,3,4,5}',
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

create or replace function public.meu_papel() returns papel
language sql stable security definer set search_path = public as $$
  select papel from perfis where id = auth.uid() and ativo
$$;
create or replace function public.e_equipe() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(meu_papel() in ('equipe','financeiro','admin','telao'), false)
$$;
create or replace function public.e_financeiro() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(meu_papel() = 'admin', false) -- valores: só administrador
$$;
create or replace function public.e_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(meu_papel() = 'admin', false)
$$;

create or replace function public.novo_usuario() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into perfis (id, email, nome)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(new.email,'@',1)));
  return new;
end $$;
create trigger ao_criar_usuario after insert on auth.users
  for each row execute function public.novo_usuario();

create table clientes (
  id uuid primary key default gen_random_uuid(),
  nome text not null, documento text, contato text, email text, telefone text,
  recorrente boolean not null default false, observacoes text,
  criado_em timestamptz not null default now()
);

create table espacos (
  id uuid primary key default gen_random_uuid(),
  nome text not null, tipo text not null default 'sala', cor text not null,
  formacao_padrao text, estado text not null default 'padrao', estado_obs text, ordem int default 0
);

create type tipo_job as enum ('locacao','podcast','gravacao_audio','gravacao_video','foto','evento_externo','transmissao','mixagem','edicao','reuniao','outro');
create type status_job as enum ('orcamento','confirmado','em_andamento','concluido','cancelado');

create table jobs (
  id uuid primary key default gen_random_uuid(),
  titulo text not null, tipo tipo_job not null default 'outro', status status_job not null default 'confirmado',
  cliente_id uuid references clientes(id), espaco_id uuid references espacos(id), local_externo text,
  inicio timestamptz not null, fim timestamptz not null, montagem_inicio timestamptz,
  equipe_toda boolean not null default false, necessidades text, observacoes text,
  responsavel_backup uuid references perfis(id), google_event_id text,
  criado_por uuid references perfis(id) default auth.uid(), criado_em timestamptz not null default now()
);

create table job_equipe (
  job_id uuid references jobs(id) on delete cascade,
  perfil_id uuid references perfis(id) on delete cascade,
  funcao text, primary key (job_id, perfil_id)
);

create table regras_rotina (
  id uuid primary key default gen_random_uuid(),
  nome text not null, quando_tipo tipo_job, quando_espaco uuid references espacos(id),
  tarefa_titulo text not null, responsavel_padrao uuid references perfis(id),
  horas_relativas int not null default 0, ativa boolean not null default true
);

create type status_tarefa as enum ('a_fazer','fazendo','aguardando','feita','cancelada');

create table tarefas (
  id uuid primary key default gen_random_uuid(),
  titulo text not null, descricao text, categoria text not null default 'geral',
  job_id uuid references jobs(id) on delete cascade, responsavel_id uuid references perfis(id),
  prazo timestamptz, status status_tarefa not null default 'a_fazer',
  depende_de uuid references tarefas(id), prioridade int not null default 2,
  regra_id uuid references regras_rotina(id),
  criado_por uuid references perfis(id) default auth.uid(), criado_em timestamptz not null default now(),
  concluida_em timestamptz
);

create table equipamentos (
  id uuid primary key default gen_random_uuid(),
  nome text not null, codigo text unique, categoria text, casa_espaco_id uuid references espacos(id),
  situacao text not null default 'disponivel', fora_destino text, fora_ate timestamptz, observacoes text
);

create table cartoes (
  id uuid primary key default gen_random_uuid(),
  numero text not null unique, capacidade text, status text not null default 'livre',
  job_id uuid references jobs(id), camera text, conteudo text, responsavel_id uuid references perfis(id),
  atualizado_em timestamptz not null default now()
);

create table materiais (
  id uuid primary key default gen_random_uuid(),
  job_id uuid references jobs(id) on delete set null, titulo text not null, tipo text,
  cartao_id uuid references cartoes(id), tamanho text, status text not null default 'pendente',
  hd text, link_drive text, link_entrega text, responsavel_id uuid references perfis(id),
  conferido_por uuid references perfis(id),
  criado_em timestamptz not null default now(), atualizado_em timestamptz not null default now()
);

create table manutencoes (
  id uuid primary key default gen_random_uuid(),
  titulo text not null, espaco_id uuid references espacos(id), equipamento_id uuid references equipamentos(id),
  aberto_por uuid references perfis(id) default auth.uid(), responsavel_id uuid references perfis(id),
  status text not null default 'aberta', custo numeric(12,2),
  aberta_em timestamptz not null default now(), feita_em timestamptz
);

create table ponto (
  id uuid primary key default gen_random_uuid(),
  perfil_id uuid not null references perfis(id) default auth.uid(),
  entrada timestamptz not null default now(), saida timestamptz,
  local text not null default 'estudio', job_id uuid references jobs(id),
  fechado_automatico boolean not null default false, lat double precision, lng double precision
);

create table extras (
  id uuid primary key default gen_random_uuid(),
  perfil_id uuid not null references perfis(id), job_id uuid references jobs(id),
  descricao text not null, horas numeric(5,2), origem text not null default 'pedido',
  status text not null default 'pendente', valor numeric(12,2),
  decidido_por uuid references perfis(id), decidido_em timestamptz, pago_em date,
  criado_em timestamptz not null default now()
);

create table servicos (
  id uuid primary key default gen_random_uuid(),
  nome text not null, descricao text, unidade text default 'un', preco numeric(12,2), ativo boolean not null default true
);

create table orcamentos (
  id uuid primary key default gen_random_uuid(),
  numero text unique, cliente_id uuid references clientes(id), projeto text not null, descricao text,
  status text not null default 'pedido', pedido_em timestamptz not null default now(), enviado_em timestamptz,
  validade date, desconto numeric(12,2) default 0, condicoes text,
  responsavel_id uuid references perfis(id), job_id uuid references jobs(id)
);

create table orcamento_itens (
  id uuid primary key default gen_random_uuid(),
  orcamento_id uuid not null references orcamentos(id) on delete cascade, servico_id uuid references servicos(id),
  descricao text not null, detalhe text, quantidade numeric(10,2) not null default 1,
  valor_unitario numeric(12,2) not null default 0, ordem int default 0
);

create table lancamentos (
  id uuid primary key default gen_random_uuid(),
  tipo text not null, categoria text, descricao text not null, valor numeric(12,2) not null,
  vencimento date, pago_em date, status text not null default 'a_pagar', codigo_barras text,
  perfil_id uuid references perfis(id), job_id uuid references jobs(id), cliente_id uuid references clientes(id),
  comprovante_url text, criado_em timestamptz not null default now()
);

alter table perfis enable row level security;
alter table clientes enable row level security;
alter table espacos enable row level security;
alter table jobs enable row level security;
alter table job_equipe enable row level security;
alter table regras_rotina enable row level security;
alter table tarefas enable row level security;
alter table equipamentos enable row level security;
alter table cartoes enable row level security;
alter table materiais enable row level security;
alter table manutencoes enable row level security;
alter table ponto enable row level security;
alter table extras enable row level security;
alter table servicos enable row level security;
alter table orcamentos enable row level security;
alter table orcamento_itens enable row level security;
alter table lancamentos enable row level security;

create policy perfis_ler on perfis for select using (id = auth.uid() or e_equipe());
create policy perfis_admin on perfis for all using (e_admin()) with check (e_admin());

do $$
declare t text;
begin
  foreach t in array array['clientes','espacos','jobs','job_equipe','tarefas','equipamentos','cartoes','materiais','manutencoes'] loop
    execute format('create policy %1$s_ler on %1$s for select using (e_equipe())', t);
    execute format('create policy %1$s_escrever on %1$s for insert with check (e_equipe() and meu_papel() <> ''telao'')', t);
    execute format('create policy %1$s_editar on %1$s for update using (e_equipe() and meu_papel() <> ''telao'')', t);
    execute format('create policy %1$s_apagar on %1$s for delete using (e_admin())', t);
  end loop;
end $$;

create policy regras_ler on regras_rotina for select using (e_equipe());
create policy regras_admin on regras_rotina for all using (e_admin()) with check (e_admin());

create policy ponto_ler on ponto for select using (perfil_id = auth.uid() or e_admin());
create policy ponto_bater on ponto for insert with check (perfil_id = auth.uid() and e_equipe());
create policy ponto_fechar on ponto for update using (perfil_id = auth.uid() or e_admin());

create policy extras_ler on extras for select using (perfil_id = auth.uid() or e_admin());
create policy extras_pedir on extras for insert with check (perfil_id = auth.uid() and status = 'pendente' and valor is null);
create policy extras_admin on extras for update using (e_admin()) with check (e_admin());

create policy servicos_ler on servicos for select using (e_financeiro());
create policy servicos_fin on servicos for all using (e_financeiro()) with check (e_financeiro());
create policy orc_fin on orcamentos for all using (e_financeiro()) with check (e_financeiro());
create policy orci_fin on orcamento_itens for all using (e_financeiro()) with check (e_financeiro());
create policy lanc_admin on lancamentos for all using (e_financeiro()) with check (e_financeiro());

revoke execute on function public.novo_usuario() from public, anon, authenticated;
revoke execute on function public.meu_papel(), public.e_equipe(), public.e_financeiro(), public.e_admin() from public, anon;
grant execute on function public.meu_papel(), public.e_equipe(), public.e_financeiro(), public.e_admin() to authenticated;

insert into espacos (nome, tipo, cor, formacao_padrao, ordem) values
 ('Estúdio 1','sala','#4C7DF0','Estúdio de música',1),
 ('Estúdio 2','sala','#1F9E87','Podcast / vídeo, set de 4 câmeras',2),
 ('Estúdio 3','sala','#E5802F','Fundo infinito',3),
 ('QG / Mixagem','sala','#8466E8','Edição e mixagem',4),
 ('Camarim','sala','#9AA3AF',null,5),
 ('Externo','externo','#D9488A',null,6);

insert into regras_rotina (nome, quando_tipo, tarefa_titulo, horas_relativas) values
 ('Backup de podcast','podcast','Backup do material (todas as câmeras e áudio)',2),
 ('Backup de foto','foto','Backup das fotos (HD + Drive)',12),
 ('Backup de evento externo','evento_externo','Backup de todo o material do evento',12),
 ('Checklist de transmissão','transmissao','Separar checklist de equipamento da transmissão',-24);

insert into regras_rotina (nome, quando_espaco, tarefa_titulo, horas_relativas)
 select 'Fundo infinito Estúdio 3', id, 'Pintar fundo infinito (decidir e agendar)', -24 from espacos where nome = 'Estúdio 3';
