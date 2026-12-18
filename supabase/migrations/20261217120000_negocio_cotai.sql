-- NEGÓCIO COT-AI SEPARADO — Vision AI
-- Separa o que é da COT-AI (produto SaaS) do que é da agência Vision AI.
-- leads e custos ganham a coluna `negocio`; contratos já se separam por
-- tipo_servico = 'cot_ai' (lançado pela RPC fechar_implantacao_cotai).

-- 1) Coluna negocio ----------------------------------------------------------------
alter table public.leads add column if not exists negocio text not null default 'vision_ai';
alter table public.leads drop constraint if exists leads_negocio_check;
alter table public.leads add constraint leads_negocio_check check (negocio in ('vision_ai', 'cotai'));
create index if not exists leads_negocio_idx on public.leads(negocio);

alter table public.custos add column if not exists negocio text not null default 'vision_ai';
alter table public.custos drop constraint if exists custos_negocio_check;
alter table public.custos add constraint custos_negocio_check check (negocio in ('vision_ai', 'cotai'));

-- 2) Estágios exclusivos do funil COT-AI marcam o lead como COT-AI -----------------
-- Cobre o arrasto no Kanban, o classificador de IA e a RPC fechar_implantacao_cotai.
create or replace function public.fn_lead_negocio_cotai()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.status in ('rotas_recebidas', 'cotacao_enviada', 'onboarding_agendado', 'implantacao', 'assinante') then
    new.negocio := 'cotai';
  end if;
  return new;
end $$;

revoke execute on function public.fn_lead_negocio_cotai() from anon, public;

drop trigger if exists trg_lead_negocio_cotai on public.leads;
create trigger trg_lead_negocio_cotai
  before insert or update of status on public.leads
  for each row execute function public.fn_lead_negocio_cotai();

-- 3) Backfill: leads que já passaram por esses estágios ou têm contrato COT-AI -------
update public.leads set negocio = 'cotai'
  where status in ('rotas_recebidas', 'cotacao_enviada', 'onboarding_agendado', 'implantacao', 'assinante')
     or id in (select lead_id from public.contratos where tipo_servico = 'cot_ai' and lead_id is not null);
