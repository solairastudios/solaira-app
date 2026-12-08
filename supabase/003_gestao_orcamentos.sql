create or replace function public.e_financeiro() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(meu_papel() in ('financeiro','admin'), false)
$$;
revoke execute on function public.e_financeiro() from public, anon;
grant execute on function public.e_financeiro() to authenticated;

create sequence if not exists orcamento_seq;
create or replace function public.numero_orcamento() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.numero is null then
    new.numero := to_char(now() at time zone 'America/Sao_Paulo', 'YYYY') || '-' || lpad(nextval('orcamento_seq')::text, 3, '0');
  end if;
  return new;
end $$;
create trigger orcamento_numero before insert on orcamentos for each row execute function public.numero_orcamento();
revoke execute on function public.numero_orcamento() from public, anon, authenticated;

alter publication supabase_realtime add table orcamentos, orcamento_itens, lancamentos, servicos;
