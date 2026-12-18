import { useEffect, useState } from "react";
import { format, startOfMonth, endOfMonth } from "date-fns";
import { DollarSign, TrendingUp, Wallet, Receipt, Users, Truck } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ESTAGIOS } from "@/components/crm/estagios";
import { supabase } from "@/integrations/supabase/client";
import { formatBRL } from "@/lib/currency";

type Resumo = {
  mrr: number;
  recebidoMes: number;
  custoMensal: number;
  porEstagio: Record<string, number>;
  totalLeads: number;
};

const SINAIS_PRODUTO: { id: string; titulo: string; cor: string }[] = [
  { id: "pagante", titulo: "Pagantes", cor: "text-success" },
  { id: "pronto_upsell", titulo: "Prontos p/ upsell", cor: "text-success" },
  { id: "ativando", titulo: "Trial ativo", cor: "text-primary" },
  { id: "esfriou_trial", titulo: "Esfriou no trial", cor: "text-warning" },
  { id: "risco_churn", titulo: "Risco de churn", cor: "text-destructive" },
  { id: "inadimplente", titulo: "Inadimplentes", cor: "text-destructive" },
];

// Sinais das empresas na base da COT-AI (Edge Function cotai-radar). Usado aqui e no Dashboard geral.
export function ProdutoCotaiCard() {
  const [sinais, setSinais] = useState<Record<string, number> | null>(null);
  const [erroRadar, setErroRadar] = useState(false);

  useEffect(() => {
    (async () => {
      const { data, error } = await supabase.functions.invoke("cotai-radar", { body: {} });
      if (error || !data?.ok) { setErroRadar(true); return; }
      const cont: Record<string, number> = {};
      (data.empresas as { sinal: string }[]).forEach((e) => { cont[e.sinal] = (cont[e.sinal] || 0) + 1; });
      setSinais(cont);
    })();
  }, []);

  return (
    <Card className="glass-card">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm flex items-center gap-2"><Truck className="h-4 w-4 text-primary" /> Produto: empresas na COT-AI</CardTitle>
      </CardHeader>
      <CardContent>
        {erroRadar && <p className="text-sm text-muted-foreground">Não consegui ler a base da COT-AI agora.</p>}
        {!erroRadar && !sinais && <Skeleton className="h-16 w-full" />}
        {sinais && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {SINAIS_PRODUTO.map((s) => (
              <div key={s.id} className="rounded-lg bg-secondary/30 px-3 py-2">
                <p className="text-[11px] text-muted-foreground truncate">{s.titulo}</p>
                <p className={`text-lg font-bold ${s.cor}`}>{sinais[s.id] || 0}</p>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// Visão geral só da COT-AI: dinheiro (contratos cot_ai + custos cotai),
// comercial (funil dos leads cotai) e produto (sinais do radar na base da COT-AI).
export default function DashboardCotai() {
  const [resumo, setResumo] = useState<Resumo | null>(null);

  useEffect(() => {
    (async () => {
      const ini = format(startOfMonth(new Date()), "yyyy-MM-dd");
      const fim = format(endOfMonth(new Date()), "yyyy-MM-dd");
      const { data: contratos } = await supabase.from("contratos").select("id").eq("tipo_servico", "cot_ai");
      const ids = (contratos || []).map((c) => c.id);
      const [leadsRes, recRes, parcRes, custosRes] = await Promise.all([
        supabase.from("leads").select("status").eq("negocio", "cotai"),
        ids.length ? supabase.from("recorrencias").select("valor_mensal").eq("ativo", true).in("contrato_id", ids) : Promise.resolve({ data: [] }),
        ids.length
          ? supabase.from("parcelas").select("valor").eq("status", "pago").gte("data_pagamento", ini).lte("data_pagamento", fim).in("contrato_id", ids)
          : Promise.resolve({ data: [] }),
        supabase.from("custos").select("valor_mensal").eq("negocio", "cotai").eq("ativo", true),
      ]);
      const porEstagio: Record<string, number> = {};
      (leadsRes.data || []).forEach((l) => { const s = l.status || "novo"; porEstagio[s] = (porEstagio[s] || 0) + 1; });
      setResumo({
        mrr: ((recRes.data || []) as { valor_mensal: number }[]).reduce((s, r) => s + Number(r.valor_mensal), 0),
        recebidoMes: ((parcRes.data || []) as { valor: number }[]).reduce((s, p) => s + Number(p.valor), 0),
        custoMensal: (custosRes.data || []).reduce((s, c) => s + Number(c.valor_mensal), 0),
        porEstagio,
        totalLeads: (leadsRes.data || []).length,
      });
    })();
  }, []);

  if (!resumo) {
    return <div className="space-y-2"><Skeleton className="h-24 w-full" /><Skeleton className="h-40 w-full" /></div>;
  }

  const resultado = resumo.mrr - resumo.custoMensal;
  const kpis = [
    { titulo: "MRR COT-AI", valor: formatBRL(resumo.mrr), icon: DollarSign },
    { titulo: "Recebido no mês", valor: formatBRL(resumo.recebidoMes), icon: Wallet },
    { titulo: "Custos mensais", valor: formatBRL(resumo.custoMensal), icon: Receipt },
    { titulo: "Resultado mensal", valor: formatBRL(resultado), icon: TrendingUp, cor: resultado >= 0 ? "text-success" : "text-destructive" },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {kpis.map((k) => (
          <Card key={k.titulo} className="glass-card">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground">{k.titulo}</CardTitle>
              <k.icon className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent><div className={`text-xl font-bold ${k.cor ?? ""}`}>{k.valor}</div></CardContent>
          </Card>
        ))}
      </div>

      <Card className="glass-card">
        <CardHeader className="pb-2 flex flex-row items-center justify-between">
          <CardTitle className="text-sm flex items-center gap-2"><Users className="h-4 w-4 text-primary" /> Comercial: funil</CardTitle>
          <span className="text-xs text-muted-foreground">{resumo.totalLeads} contato{resumo.totalLeads !== 1 ? "s" : ""}</span>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2">
            {ESTAGIOS.map((e) => (
              <div key={e.id} className="rounded-lg bg-secondary/30 px-3 py-2">
                <p className="text-[11px] text-muted-foreground truncate">{e.title}</p>
                <p className="text-lg font-bold">{resumo.porEstagio[e.id] || 0}</p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <ProdutoCotaiCard />
    </div>
  );
}
