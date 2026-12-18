import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import CRM from "@/pages/CRM";
import RadarCotai from "@/components/crm/RadarCotai";
import LeadDrawer from "@/components/crm/LeadDrawer";
import FecharImplantacaoDialog from "@/components/crm/FecharImplantacaoDialog";
import { ESTAGIO_IMPLANTACAO } from "@/components/crm/estagios";
import DashboardCotai from "@/components/cotai/DashboardCotai";
import ContatosCotai from "@/components/cotai/ContatosCotai";
import FinanceiroCotai from "@/components/cotai/FinanceiroCotai";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import type { Tables } from "@/integrations/supabase/types";

type Lead = Tables<"leads">;

const ABAS = ["dashboard", "comercial", "clientes", "contatos", "financeiro"] as const;

// Tudo da COT-AI num lugar só, separado da agência: dashboard, comercial (CRM),
// clientes do produto (radar), contatos e financeiro (receitas e custos).
// secao: rotas /cotai/clientes e /cotai/contatos (itens da sidebar no modo COT-AI) mostram só aquela parte.
export default function Cotai({ secao }: { secao?: "clientes" | "contatos" }) {
  const [params, setParams] = useSearchParams();
  const aba = (ABAS as readonly string[]).includes(params.get("aba") ?? "") ? params.get("aba")! : "dashboard";
  const [drawerLead, setDrawerLead] = useState<Lead | null>(null);
  const [implantacaoLead, setImplantacaoLead] = useState<Lead | null>(null);
  const { toast } = useToast();

  async function abrirLeadPorId(leadId: string) {
    const { data } = await supabase.from("leads").select("*").eq("id", leadId).maybeSingle();
    if (data) setDrawerLead(data);
    else toast({ title: "Lead não encontrado", variant: "destructive" });
  }

  async function handleStatusChange(leadId: string, status: string) {
    if (!drawerLead) return;
    if (status === ESTAGIO_IMPLANTACAO) { setImplantacaoLead(drawerLead); return; }
    const { error } = await supabase.from("leads").update({ status, status_mudou_em: new Date().toISOString() }).eq("id", leadId);
    if (error) { toast({ title: "Erro ao mover lead", description: error.message, variant: "destructive" }); return; }
    setDrawerLead({ ...drawerLead, status });
  }

  const drawers = (
    <>
      <LeadDrawer
        lead={drawerLead}
        open={!!drawerLead}
        onClose={() => setDrawerLead(null)}
        onStatusChange={handleStatusChange}
        onLeadUpdate={(l) => setDrawerLead(l.negocio === "cotai" ? l : null)}
        onLeadDelete={() => setDrawerLead(null)}
      />
      <FecharImplantacaoDialog
        lead={implantacaoLead}
        onClose={() => setImplantacaoLead(null)}
        onDone={() => { setImplantacaoLead(null); setDrawerLead(null); }}
      />
    </>
  );

  if (secao) {
    return (
      <div className="space-y-4">
        <div>
          <h1 className="text-2xl font-bold">{secao === "clientes" ? "Clientes COT-AI" : "Contatos COT-AI"}</h1>
          <p className="text-sm text-muted-foreground">
            {secao === "clientes" ? "Empresas usando a COT-AI, com sinais de trial, churn e upsell." : "Todos os contatos do funil da COT-AI."}
          </p>
        </div>
        {secao === "clientes"
          ? <RadarCotai onAbrirLead={abrirLeadPorId} />
          : <ContatosCotai onEditar={setDrawerLead} />}
        {drawers}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">COT-AI</h1>
        <p className="text-sm text-muted-foreground">Comercial, clientes, contatos e financeiro do produto, separados da agência.</p>
      </div>

      <Tabs value={aba} onValueChange={(v) => setParams({ aba: v }, { replace: true })}>
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="dashboard">Dashboard</TabsTrigger>
          <TabsTrigger value="comercial">Comercial (CRM)</TabsTrigger>
          <TabsTrigger value="clientes">Clientes</TabsTrigger>
          <TabsTrigger value="contatos">Contatos</TabsTrigger>
          <TabsTrigger value="financeiro">Financeiro</TabsTrigger>
        </TabsList>

        <TabsContent value="dashboard"><DashboardCotai /></TabsContent>
        <TabsContent value="comercial"><CRM negocio="cotai" embutido /></TabsContent>
        <TabsContent value="clientes"><RadarCotai onAbrirLead={abrirLeadPorId} /></TabsContent>
        <TabsContent value="contatos"><ContatosCotai onEditar={setDrawerLead} /></TabsContent>
        <TabsContent value="financeiro"><FinanceiroCotai /></TabsContent>
      </Tabs>

      {drawers}
    </div>
  );
}
