create or replace function public.novo_usuario() returns trigger
language plpgsql security definer set search_path = public as $$
declare primeiro boolean;
begin
  select not exists (select 1 from perfis) into primeiro;
  insert into perfis (id, email, nome, papel)
  values (new.id, new.email,
          coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(new.email,'@',1)),
          case when primeiro then 'admin'::papel else 'pendente'::papel end);
  return new;
end $$;
revoke execute on function public.novo_usuario() from public, anon, authenticated;

alter publication supabase_realtime add table perfis, espacos, clientes, jobs, job_equipe, tarefas, cartoes, materiais, equipamentos, manutencoes;
