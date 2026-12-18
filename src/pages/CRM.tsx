import { useEffect, useState, useCallback } from "react";
import {
  DndContext, DragEndEvent, DragOverEvent, DragOverlay, DragStartEvent,
  PointerSensor, useSensor, useSensors, closestCorners,
} from "@dnd-kit/core";
import { supabase } from "@/integrations/supabase/client";
import KanbanColumn from "@/components/crm/KanbanColumn";
import LeadCard from "@/components/crm/LeadCard";
import LeadDrawer from "@/components/crm/LeadDrawer";
import AddLeadDialog from "@/components/crm/AddLeadDialog";
import FecharImplantacaoDialog from "@/components/crm/FecharImplantacaoDialog";
import { ESTAGIOS, ESTAGIO_IMPLANTACAO } from "@/components/crm/estagios";
import { useNegocio, negocioPadrao, type NegocioFiltro } from "@/contexts/NegocioContext";
import type { Tables } from "@/integrations/supabase/types";

type Lead = Tables<"leads">;

const COLUNAS = ESTAGIOS;

// Segue o seletor de negócio do topo; a prop `negocio` fixa o filtro (ex.: aba da página /cotai).
export default function CRM({ negocio: negocioFixo, embutido = false }: { negocio?: NegocioFiltro; embutido?: boolean }) {
  const { negocio: negocioGlobal } = useNegocio();
  const negocio = negocioFixo ?? negocioGlobal;
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeLead, setActiveLead] = useState<Lead | null>(null);
  const [drawerLead, setDrawerLead] = useState<Lead | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [implantacaoLead, setImplantacaoLead] = useState<Lead | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } })
  );

  const fetchLeads = useCallback(async () => {
    let query = supabase.from("leads").select("*").order("criado_em", { ascending: false });
    if (negocio !== "todos") query = query.eq("negocio", negocio);
    const { data } = await query;
    setLeads(data || []);
    setLoading(false);
  }, [negocio]);

  useEffect(() => {
    fetchLeads();

    const channel = supabase
      .channel(`leads-realtime-${negocio}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "leads" }, () => {
        fetchLeads();
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [fetchLeads, negocio]);

  function getLeadsByStatus(status: string) {
    return leads.filter(l => (l.status || "novo") === status);
  }

  function handleDragStart(event: DragStartEvent) {
    const lead = leads.find(l => l.id === event.active.id);
    setActiveLead(lead || null);
  }

  async function handleDragEnd(event: DragEndEvent) {
    setActiveLead(null);
    const { active, over } = event;
    if (!over) return;

    const leadId = active.id as string;
    // The "over" could be a column id or another lead id
    let newStatus: string | undefined;

    // Check if dropped over a column directly
    const column = COLUNAS.find(c => c.id === over.id);
    if (column) {
      newStatus = column.id;
    } else {
      // Dropped over another lead — find which column that lead is in
      const overLead = leads.find(l => l.id === over.id);
      if (overLead) {
        newStatus = overLead.status || "novo";
      }
    }

    if (!newStatus) return;

    const currentLead = leads.find(l => l.id === leadId);
    if (currentLead && (currentLead.status || "novo") === newStatus) return;

    // Implantação passa pelo diálogo que lança contrato/parcelas/recorrência
    if (newStatus === ESTAGIO_IMPLANTACAO) {
      if (currentLead) setImplantacaoLead(currentLead);
      return;
    }

    // Optimistic update
    setLeads(prev => prev.map(l => l.id === leadId ? { ...l, status: newStatus! } : l));

    await supabase.from("leads").update({ status: newStatus, status_mudou_em: new Date().toISOString() }).eq("id", leadId);

    // Dispara automação se configurada para o novo estágio
    const movedLead = leads.find(l => l.id === leadId);
    if (movedLead) {
      supabase.functions.invoke("process-automation", {
        body: { lead_id: leadId, novo_status: newStatus, lead_nome: movedLead.nome },
      }).catch(() => {});
    }
  }

  function handleDragOver(event: DragOverEvent) {
    // Optional: could add visual feedback
  }

  function handleLeadClick(lead: Lead) {
    setDrawerLead(lead);
    setDrawerOpen(true);
  }

  async function handleStatusChange(leadId: string, newStatus: string) {
    const currentLead = leads.find(l => l.id === leadId);
    if (newStatus === ESTAGIO_IMPLANTACAO) {
      if (currentLead) setImplantacaoLead(currentLead);
      return;
    }
    setLeads(prev => prev.map(l => l.id === leadId ? { ...l, status: newStatus } : l));
    setDrawerLead(prev => prev && prev.id === leadId ? { ...prev, status: newStatus } : prev);
    await supabase.from("leads").update({ status: newStatus, status_mudou_em: new Date().toISOString() }).eq("id", leadId);

    // Dispara automação se configurada para o novo estágio
    if (currentLead) {
      supabase.functions.invoke("process-automation", {
        body: { lead_id: leadId, novo_status: newStatus, lead_nome: currentLead.nome },
      }).catch(() => {});
    }
  }

  function handleLeadUpdate(updatedLead: Lead) {
    // Trocou de negócio no drawer: sai deste pipeline
    if (negocio !== "todos" && updatedLead.negocio !== negocio) {
      setLeads(prev => prev.filter(l => l.id !== updatedLead.id));
      setDrawerOpen(false);
      return;
    }
    setLeads(prev => prev.map(l => l.id === updatedLead.id ? updatedLead : l));
    setDrawerLead(prev => prev && prev.id === updatedLead.id ? updatedLead : prev);
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="h-8 w-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        {embutido
          ? <p className="text-sm text-muted-foreground">{leads.length} lead{leads.length !== 1 ? "s" : ""} no funil</p>
          : <h1 className="text-2xl font-bold">CRM — Pipeline de Leads</h1>}
        <AddLeadDialog negocio={negocioPadrao(negocio)} />
      </div>

      <div className="overflow-x-auto pb-4">
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
          onDragOver={handleDragOver}
        >
          <div className="flex gap-3 min-w-max">
            {COLUNAS.map((col) => (
              <KanbanColumn
                key={col.id}
                id={col.id}
                title={col.title}
                leads={getLeadsByStatus(col.id)}
                onLeadClick={handleLeadClick}
                mostrarNegocio={negocio === "todos"}
              />
            ))}
          </div>

          <DragOverlay>
            {activeLead ? (
              <div className="opacity-90 rotate-2">
                <LeadCard lead={activeLead} onClick={() => {}} />
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      </div>

      <FecharImplantacaoDialog
        lead={implantacaoLead}
        onClose={() => setImplantacaoLead(null)}
        onDone={() => {
          setImplantacaoLead(null);
          setDrawerOpen(false);
          fetchLeads();
        }}
      />

      <LeadDrawer
        lead={drawerLead}
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        onStatusChange={handleStatusChange}
        onLeadUpdate={handleLeadUpdate}
        onLeadDelete={(leadId) => {
          setLeads(prev => prev.filter(l => l.id !== leadId));
          setDrawerOpen(false);
        }}
      />
    </div>
  );
}
