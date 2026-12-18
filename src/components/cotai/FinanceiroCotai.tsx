import { useCallback, useEffect, useState } from "react";
import { format, startOfMonth, endOfMonth, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Plus, Pencil, Trash2, Check, Undo2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { CurrencyInput } from "@/components/ui/currency-input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { formatBRL, parseBRL } from "@/lib/currency";
import type { Tables } from "@/integrations/supabase/types";

type Custo = Tables<"custos">;
type Parcela = Tables<"parcelas"> & { contratos: { cliente_nome: string } | null };
type Recorrencia = Tables<"recorrencias"> & { contratos: { cliente_nome: string } | null };

const CATEGORIAS: Record<string, string> = {
  vps: "VPS", api: "API", token: "Token", ferramenta: "Ferramenta", outro: "Outro",
};

type Exclusao = { tabela: "parcelas" | "recorrencias" | "custos"; id: string; nome: string } | null;

// Financeiro só da COT-AI: receitas = contratos tipo 'cot_ai' (parcelas + recorrências),
// custos = custos com negocio 'cotai'. O Financeiro geral (/financeiro) não mostra nada disso.
export default function FinanceiroCotai() {
  const [parcelas, setParcelas] = useState<Parcela[]>([]);
  const [recorrencias, setRecorrencias] = useState<Recorrencia[]>([]);
  const [custos, setCustos] = useState<Custo[]>([]);
  const [loading, setLoading] = useState(true);
  const [exclusao, setExclusao] = useState<Exclusao>(null);
  const [editParcela, setEditParcela] = useState<Parcela | null>(null);
  const [editRec, setEditRec] = useState<Recorrencia | null>(null);
  const [custoDialog, setCustoDialog] = useState<Partial<Custo> | null>(null);
  const { toast } = useToast();

  const carregar = useCallback(async () => {
    const { data: contratos } = await supabase.from("contratos").select("id").eq("tipo_servico", "cot_ai");
    const ids = (contratos || []).map((c) => c.id);
    const [pRes, rRes, cRes] = await Promise.all([
      ids.length
        ? supabase.from("parcelas").select("*, contratos(cliente_nome)").in("contrato_id", ids).order("data_vencimento")
        : Promise.resolve({ data: [] }),
      ids.length
        ? supabase.from("recorrencias").select("*, contratos(cliente_nome)").in("contrato_id", ids)
        : Promise.resolve({ data: [] }),
      supabase.from("custos").select("*").eq("negocio", "cotai").order("criado_em", { ascending: false }),
    ]);
    setParcelas((pRes.data as Parcela[]) || []);
    setRecorrencias((rRes.data as Recorrencia[]) || []);
    setCustos(cRes.data || []);
    setLoading(false);
  }, []);

  useEffect(() => { carregar(); }, [carregar]);

  const hoje = format(new Date(), "yyyy-MM-dd");
  const ini = format(startOfMonth(new Date()), "yyyy-MM-dd");
  const fim = format(endOfMonth(new Date()), "yyyy-MM-dd");
  const mrr = recorrencias.filter((r) => r.ativo).reduce((s, r) => s + Number(r.valor_mensal), 0);
  const recebidoMes = parcelas
    .filter((p) => p.status === "pago" && p.data_pagamento && p.data_pagamento >= ini && p.data_pagamento <= fim)
    .reduce((s, p) => s + Number(p.valor), 0);
  const aReceber = parcelas.filter((p) => p.status !== "pago").reduce((s, p) => s + Number(p.valor), 0);
  const custoMensal = custos.filter((c) => c.ativo).reduce((s, c) => s + Number(c.valor_mensal), 0);
  const resultado = mrr - custoMensal;

  async function alternarPago(p: Parcela) {
    const pago = p.status !== "pago";
    const { error } = await supabase.from("parcelas")
      .update({ status: pago ? "pago" : "pendente", data_pagamento: pago ? hoje : null })
      .eq("id", p.id);
    if (error) { toast({ title: "Erro ao atualizar parcela", description: error.message, variant: "destructive" }); return; }
    toast({ title: pago ? "Parcela marcada como paga" : "Pagamento desfeito" });
    carregar();
  }

  async function salvarParcela() {
    if (!editParcela) return;
    const { error } = await supabase.from("parcelas").update({
      descricao: editParcela.descricao,
      valor: Number(editParcela.valor),
      data_vencimento: editParcela.data_vencimento,
    }).eq("id", editParcela.id);
    if (error) { toast({ title: "Erro ao salvar parcela", description: error.message, variant: "destructive" }); return; }
    toast({ title: "Parcela atualizada" });
    setEditParcela(null);
    carregar();
  }

  async function salvarRecorrencia() {
    if (!editRec) return;
    const { error } = await supabase.from("recorrencias").update({
      valor_mensal: Number(editRec.valor_mensal),
      dia_vencimento: Math.min(Math.max(Number(editRec.dia_vencimento) || 1, 1), 28),
    }).eq("id", editRec.id);
    if (error) { toast({ title: "Erro ao salvar assinatura", description: error.message, variant: "destructive" }); return; }
    toast({ title: "Assinatura atualizada" });
    setEditRec(null);
    carregar();
  }

  async function alternarRecorrencia(r: Recorrencia) {
    const { error } = await supabase.from("recorrencias").update({ ativo: !r.ativo }).eq("id", r.id);
    if (error) { toast({ title: "Erro", description: error.message, variant: "destructive" }); return; }
    toast({ title: r.ativo ? "Assinatura pausada" : "Assinatura reativada" });
    carregar();
  }

  async function salvarCusto() {
    if (!custoDialog?.nome?.trim() || !Number(custoDialog.valor_mensal)) {
      toast({ title: "Informe nome e valor mensal", variant: "destructive" });
      return;
    }
    const payload = {
      nome: custoDialog.nome.trim(),
      categoria: custoDialog.categoria || "outro",
      valor_mensal: Number(custoDialog.valor_mensal),
      data_renovacao: custoDialog.data_renovacao || null,
      negocio: "cotai",
      escopo: "empresa",
    };
    const { error } = custoDialog.id
      ? await supabase.from("custos").update(payload).eq("id", custoDialog.id)
      : await supabase.from("custos").insert({ ...payload, ativo: true });
    if (error) { toast({ title: "Erro ao salvar custo", description: error.message, variant: "destructive" }); return; }
    toast({ title: custoDialog.id ? "Custo atualizado" : "Custo cadastrado" });
    setCustoDialog(null);
    carregar();
  }

  async function alternarCusto(c: Custo) {
    const { error } = await supabase.from("custos").update({ ativo: !c.ativo }).eq("id", c.id);
    if (error) { toast({ title: "Erro", description: error.message, variant: "destructive" }); return; }
    toast({ title: c.ativo ? "Custo desativado" : "Custo reativado" });
    carregar();
  }

  async function confirmarExclusao() {
    if (!exclusao) return;
    const { error } = await supabase.from(exclusao.tabela).delete().eq("id", exclusao.id);
    if (error) toast({ title: "Erro ao excluir", description: error.message, variant: "destructive" });
    else toast({ title: `${exclusao.nome} excluído` });
    setExclusao(null);
    carregar();
  }

  if (loading) {
    return <div className="space-y-2"><Skeleton className="h-24 w-full" /><Skeleton className="h-48 w-full" /></div>;
  }

  const resumo = [
    { titulo: "MRR COT-AI", valor: formatBRL(mrr) },
    { titulo: "Recebido no mês", valor: formatBRL(recebidoMes) },
    { titulo: "A receber", valor: formatBRL(aReceber) },
    { titulo: "Custos mensais", valor: formatBRL(custoMensal) },
    { titulo: "Resultado mensal", valor: formatBRL(resultado), cor: resultado >= 0 ? "text-success" : "text-destructive" },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {resumo.map((r) => (
          <Card key={r.titulo} className="glass-card">
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">{r.titulo}</p>
              <p className={`text-lg font-bold ${r.cor ?? ""}`}>{r.valor}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Receitas */}
      <Card className="glass-card">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Receitas: parcelas</CardTitle>
          <p className="text-xs text-muted-foreground">Implantação e mensalidades lançadas ao mover um lead para "Implantação" no CRM da COT-AI.</p>
        </CardHeader>
        <CardContent className="space-y-1.5">
          {parcelas.length === 0 && <p className="text-sm text-muted-foreground py-4 text-center">Nenhuma receita da COT-AI ainda.</p>}
          {parcelas.map((p) => {
            const atrasada = p.status !== "pago" && p.data_vencimento < hoje;
            return (
              <div key={p.id} className="flex items-center gap-3 rounded-lg border border-border px-3 py-2 text-sm">
                <div className="flex-1 min-w-0">
                  <p className="font-medium truncate">{p.contratos?.cliente_nome ?? "—"}</p>
                  <p className="text-xs text-muted-foreground truncate">
                    {p.descricao} · vence {format(parseISO(p.data_vencimento), "dd/MM/yyyy", { locale: ptBR })}
                  </p>
                </div>
                <span className="font-semibold whitespace-nowrap">{formatBRL(Number(p.valor))}</span>
                <Badge className={p.status === "pago" ? "bg-success/20 text-success" : atrasada ? "bg-destructive/20 text-destructive" : "bg-warning/20 text-warning"}>
                  {p.status === "pago" ? "Pago" : atrasada ? "Atrasada" : "Pendente"}
                </Badge>
                <Button size="icon" variant="ghost" className="h-7 w-7" title={p.status === "pago" ? "Desfazer pagamento" : "Marcar como pago"} onClick={() => alternarPago(p)}>
                  {p.status === "pago" ? <Undo2 className="h-3.5 w-3.5" /> : <Check className="h-3.5 w-3.5" />}
                </Button>
                <Button size="icon" variant="ghost" className="h-7 w-7" title="Editar" onClick={() => setEditParcela({ ...p })}>
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
                <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" title="Excluir" onClick={() => setExclusao({ tabela: "parcelas", id: p.id, nome: "Parcela" })}>
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Assinaturas */}
      <Card className="glass-card">
        <CardHeader className="pb-2"><CardTitle className="text-sm">Assinaturas (MRR)</CardTitle></CardHeader>
        <CardContent className="space-y-1.5">
          {recorrencias.length === 0 && <p className="text-sm text-muted-foreground py-4 text-center">Nenhuma assinatura ativa.</p>}
          {recorrencias.map((r) => (
            <div key={r.id} className="flex items-center gap-3 rounded-lg border border-border px-3 py-2 text-sm">
              <div className="flex-1 min-w-0">
                <p className="font-medium truncate">{r.contratos?.cliente_nome ?? "—"}</p>
                <p className="text-xs text-muted-foreground">Vence todo dia {r.dia_vencimento}</p>
              </div>
              <span className="font-semibold whitespace-nowrap">{formatBRL(Number(r.valor_mensal))}/mês</span>
              <Switch checked={!!r.ativo} onCheckedChange={() => alternarRecorrencia(r)} />
              <Button size="icon" variant="ghost" className="h-7 w-7" title="Editar" onClick={() => setEditRec({ ...r })}>
                <Pencil className="h-3.5 w-3.5" />
              </Button>
              <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" title="Excluir" onClick={() => setExclusao({ tabela: "recorrencias", id: r.id, nome: "Assinatura" })}>
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Custos */}
      <Card className="glass-card">
        <CardHeader className="pb-2 flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-sm">Custos da COT-AI</CardTitle>
            <p className="text-xs text-muted-foreground">Infra, APIs e ferramentas que só existem por causa do produto.</p>
          </div>
          <Button size="sm" className="gap-1.5" onClick={() => setCustoDialog({ categoria: "api" })}>
            <Plus className="h-4 w-4" /> Novo custo
          </Button>
        </CardHeader>
        <CardContent className="space-y-1.5">
          {custos.length === 0 && <p className="text-sm text-muted-foreground py-4 text-center">Nenhum custo cadastrado.</p>}
          {custos.map((c) => (
            <div key={c.id} className={`flex items-center gap-3 rounded-lg border border-border px-3 py-2 text-sm ${c.ativo ? "" : "opacity-50"}`}>
              <div className="flex-1 min-w-0">
                <p className="font-medium truncate">{c.nome}</p>
                <p className="text-xs text-muted-foreground">
                  {CATEGORIAS[c.categoria] ?? c.categoria}
                  {c.data_renovacao && ` · renova ${format(parseISO(c.data_renovacao), "dd/MM/yyyy")}`}
                </p>
              </div>
              <span className="font-semibold whitespace-nowrap">{formatBRL(Number(c.valor_mensal))}/mês</span>
              <Switch checked={c.ativo} onCheckedChange={() => alternarCusto(c)} />
              <Button size="icon" variant="ghost" className="h-7 w-7" title="Editar" onClick={() => setCustoDialog({ ...c })}>
                <Pencil className="h-3.5 w-3.5" />
              </Button>
              <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" title="Excluir" onClick={() => setExclusao({ tabela: "custos", id: c.id, nome: c.nome })}>
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Editar parcela */}
      <Dialog open={!!editParcela} onOpenChange={(o) => !o && setEditParcela(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader><DialogTitle>Editar parcela</DialogTitle></DialogHeader>
          {editParcela && (
            <div className="space-y-3">
              <div className="space-y-1"><Label>Descrição</Label>
                <Input value={editParcela.descricao ?? ""} onChange={(e) => setEditParcela({ ...editParcela, descricao: e.target.value })} /></div>
              <div className="space-y-1"><Label>Valor</Label>
                <CurrencyInput value={String(editParcela.valor)} onChange={(v) => setEditParcela({ ...editParcela, valor: parseBRL(v) })} /></div>
              <div className="space-y-1"><Label>Vencimento</Label>
                <Input type="date" value={editParcela.data_vencimento} onChange={(e) => setEditParcela({ ...editParcela, data_vencimento: e.target.value })} /></div>
            </div>
          )}
          <DialogFooter><Button onClick={salvarParcela}>Salvar</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Editar assinatura */}
      <Dialog open={!!editRec} onOpenChange={(o) => !o && setEditRec(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader><DialogTitle>Editar assinatura</DialogTitle></DialogHeader>
          {editRec && (
            <div className="space-y-3">
              <div className="space-y-1"><Label>Valor mensal</Label>
                <CurrencyInput value={String(editRec.valor_mensal)} onChange={(v) => setEditRec({ ...editRec, valor_mensal: parseBRL(v) })} /></div>
              <div className="space-y-1"><Label>Dia de vencimento (1–28)</Label>
                <Input type="number" min={1} max={28} value={editRec.dia_vencimento} onChange={(e) => setEditRec({ ...editRec, dia_vencimento: Number(e.target.value) })} /></div>
            </div>
          )}
          <DialogFooter><Button onClick={salvarRecorrencia}>Salvar</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Novo / editar custo */}
      <Dialog open={!!custoDialog} onOpenChange={(o) => !o && setCustoDialog(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader><DialogTitle>{custoDialog?.id ? "Editar custo" : "Novo custo da COT-AI"}</DialogTitle></DialogHeader>
          {custoDialog && (
            <div className="space-y-3">
              <div className="space-y-1"><Label>Nome</Label>
                <Input value={custoDialog.nome ?? ""} onChange={(e) => setCustoDialog({ ...custoDialog, nome: e.target.value })} placeholder="Supabase, Vercel, API de CT-e..." /></div>
              <div className="space-y-1"><Label>Categoria</Label>
                <Select value={custoDialog.categoria ?? "outro"} onValueChange={(v) => setCustoDialog({ ...custoDialog, categoria: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(CATEGORIAS).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
                  </SelectContent>
                </Select></div>
              <div className="space-y-1"><Label>Valor mensal</Label>
                <CurrencyInput value={custoDialog.valor_mensal ? String(custoDialog.valor_mensal) : ""} onChange={(v) => setCustoDialog({ ...custoDialog, valor_mensal: parseBRL(v) })} /></div>
              <div className="space-y-1"><Label>Renovação (opcional)</Label>
                <Input type="date" value={custoDialog.data_renovacao ?? ""} onChange={(e) => setCustoDialog({ ...custoDialog, data_renovacao: e.target.value || null })} /></div>
            </div>
          )}
          <DialogFooter><Button onClick={salvarCusto}>Salvar</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!exclusao} onOpenChange={(o) => !o && setExclusao(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir {exclusao?.nome}?</AlertDialogTitle>
            <AlertDialogDescription>Essa ação não pode ser desfeita.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={confirmarExclusao} className="bg-destructive text-destructive-foreground">Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
