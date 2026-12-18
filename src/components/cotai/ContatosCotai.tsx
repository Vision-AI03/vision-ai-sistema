import { useCallback, useEffect, useState } from "react";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Pencil, Trash2, Search, ArrowRightLeft } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import AddLeadDialog from "@/components/crm/AddLeadDialog";
import { ESTAGIO_LABEL } from "@/components/crm/estagios";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import type { Tables } from "@/integrations/supabase/types";

type Lead = Tables<"leads">;

function bate(l: Lead, termo: string) {
  const t = termo.trim().toLowerCase();
  if (!t) return true;
  return [l.nome, l.empresa, l.telefone, l.email].some((v) => v?.toLowerCase().includes(t));
}

// Contatos da COT-AI (leads com negocio = 'cotai'). "Trazer da Vision AI" move
// leads que entraram pelo WhatsApp da agência mas são do funil da COT-AI.
export default function ContatosCotai({ onEditar }: { onEditar: (lead: Lead) => void }) {
  const [contatos, setContatos] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [busca, setBusca] = useState("");
  const [excluir, setExcluir] = useState<Lead | null>(null);
  const [trazerOpen, setTrazerOpen] = useState(false);
  const [visionLeads, setVisionLeads] = useState<Lead[]>([]);
  const [buscaVision, setBuscaVision] = useState("");
  const { toast } = useToast();

  const carregar = useCallback(async () => {
    const { data } = await supabase.from("leads").select("*").eq("negocio", "cotai").order("criado_em", { ascending: false });
    setContatos(data || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    carregar();
    const channel = supabase
      .channel("leads-contatos-cotai")
      .on("postgres_changes", { event: "*", schema: "public", table: "leads" }, () => carregar())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [carregar]);

  async function abrirTrazer() {
    setTrazerOpen(true);
    const { data } = await supabase.from("leads").select("*").eq("negocio", "vision_ai").order("criado_em", { ascending: false });
    setVisionLeads(data || []);
  }

  async function mover(lead: Lead) {
    const { error } = await supabase.from("leads").update({ negocio: "cotai" }).eq("id", lead.id);
    if (error) { toast({ title: "Erro ao mover", description: error.message, variant: "destructive" }); return; }
    toast({ title: `${lead.nome} agora é contato da COT-AI` });
    setVisionLeads((prev) => prev.filter((l) => l.id !== lead.id));
    carregar();
  }

  async function confirmarExclusao() {
    if (!excluir) return;
    const { error } = await supabase.from("leads").delete().eq("id", excluir.id);
    if (error) toast({ title: "Erro ao excluir", description: error.message, variant: "destructive" });
    else toast({ title: "Contato excluído" });
    setExcluir(null);
    carregar();
  }

  if (loading) {
    return <div className="space-y-2"><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /></div>;
  }

  const lista = contatos.filter((l) => bate(l, busca));

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 flex-wrap">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="h-4 w-4 absolute left-2.5 top-2.5 text-muted-foreground" />
          <Input className="pl-8 h-9" placeholder="Buscar por nome, empresa, telefone ou email" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>
        <Button size="sm" variant="outline" className="gap-1.5" onClick={abrirTrazer}>
          <ArrowRightLeft className="h-4 w-4" /> Trazer da Vision AI
        </Button>
        <AddLeadDialog negocio="cotai" rotulo="Novo contato" />
      </div>

      <p className="text-sm text-muted-foreground">
        <span className="font-medium text-foreground">{contatos.length}</span> contato{contatos.length !== 1 ? "s" : ""} da COT-AI
      </p>

      <Card className="glass-card">
        <CardContent className="p-2 space-y-1">
          {lista.length === 0 && (
            <p className="text-sm text-muted-foreground py-6 text-center">
              {contatos.length === 0 ? "Nenhum contato ainda. Cadastre um ou traga leads da Vision AI." : "Nada encontrado."}
            </p>
          )}
          {lista.map((l) => (
            <div key={l.id} className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm hover:bg-secondary/40">
              <div className="flex-1 min-w-0">
                <p className="font-medium truncate">{l.nome}{l.empresa && <span className="text-muted-foreground font-normal"> · {l.empresa}</span>}</p>
                <p className="text-xs text-muted-foreground truncate">
                  {[l.telefone, l.email?.endsWith("@whatsapp.local") ? null : l.email].filter(Boolean).join(" · ") || "sem contato"}
                </p>
              </div>
              <Badge variant="outline" className="whitespace-nowrap">{ESTAGIO_LABEL[l.status || "novo"] ?? l.status}</Badge>
              <span className="text-xs text-muted-foreground whitespace-nowrap hidden md:inline">
                {l.ultima_mensagem_whatsapp
                  ? `msg ${formatDistanceToNow(new Date(l.ultima_mensagem_whatsapp), { locale: ptBR, addSuffix: true })}`
                  : l.criado_em ? `criado ${formatDistanceToNow(new Date(l.criado_em), { locale: ptBR, addSuffix: true })}` : ""}
              </span>
              <Button size="icon" variant="ghost" className="h-7 w-7" title="Editar" onClick={() => onEditar(l)}>
                <Pencil className="h-3.5 w-3.5" />
              </Button>
              <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" title="Excluir" onClick={() => setExcluir(l)}>
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>

      <Dialog open={trazerOpen} onOpenChange={setTrazerOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Trazer leads da Vision AI</DialogTitle>
            <DialogDescription>Mova para a COT-AI os leads que são do funil do produto (ex.: transportadoras abordadas sobre cotação).</DialogDescription>
          </DialogHeader>
          <Input placeholder="Buscar" value={buscaVision} onChange={(e) => setBuscaVision(e.target.value)} />
          <ScrollArea className="h-[360px]">
            <div className="space-y-1 pr-3">
              {visionLeads.filter((l) => bate(l, buscaVision)).map((l) => (
                <div key={l.id} className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm">
                  <div className="flex-1 min-w-0">
                    <p className="font-medium truncate">{l.nome}</p>
                    <p className="text-xs text-muted-foreground truncate">{[l.empresa, l.telefone].filter(Boolean).join(" · ")}</p>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => mover(l)}>Mover</Button>
                </div>
              ))}
            </div>
          </ScrollArea>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!excluir} onOpenChange={(o) => !o && setExcluir(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir {excluir?.nome}?</AlertDialogTitle>
            <AlertDialogDescription>O lead e o histórico dele no CRM serão apagados. Essa ação não pode ser desfeita.</AlertDialogDescription>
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
