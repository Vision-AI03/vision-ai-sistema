import { createContext, useContext, useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";

// Negócio ativo no seletor do topo da sidebar. "todos" soma Vision AI + COT-AI.
// Lead e custo têm a coluna `negocio`; contrato é da COT-AI quando tipo_servico = 'cot_ai'
// (parcelas e recorrências herdam pelo contrato_id).
export type Negocio = "vision_ai" | "cotai";
export type NegocioFiltro = Negocio | "todos";

const CHAVE = "vision.negocio";

function lerSalvo(): NegocioFiltro {
  try {
    const v = localStorage.getItem(CHAVE);
    if (v === "vision_ai" || v === "cotai" || v === "todos") return v;
  } catch { /* storage bloqueado: usa o padrão */ }
  return "vision_ai";
}

type Ctx = { negocio: NegocioFiltro; setNegocio: (n: NegocioFiltro) => void };
const NegocioContext = createContext<Ctx>({ negocio: "vision_ai", setNegocio: () => {} });

export function NegocioProvider({ children }: { children: ReactNode }) {
  const [negocio, setNegocioState] = useState<NegocioFiltro>(lerSalvo);

  function setNegocio(n: NegocioFiltro) {
    setNegocioState(n);
    try { localStorage.setItem(CHAVE, n); } catch { /* ignora */ }
  }

  return <NegocioContext.Provider value={{ negocio, setNegocio }}>{children}</NegocioContext.Provider>;
}

export function useNegocio() {
  return useContext(NegocioContext);
}

/** Negócio usado ao CRIAR algo quando o filtro está em "todos". */
export function negocioPadrao(n: NegocioFiltro): Negocio {
  return n === "todos" ? "vision_ai" : n;
}

/** Lead ou custo (coluna `negocio`) passa no filtro? */
export function passaNegocio(valor: string | null | undefined, filtro: NegocioFiltro) {
  return filtro === "todos" || (valor || "vision_ai") === filtro;
}

/** Contrato (por id) passa no filtro? `cotai` = ids dos contratos tipo 'cot_ai'. */
export function passaContrato(contratoId: string | null | undefined, cotai: Set<string>, filtro: NegocioFiltro) {
  if (filtro === "todos") return true;
  const ehCotai = !!contratoId && cotai.has(contratoId);
  return filtro === "cotai" ? ehCotai : !ehCotai;
}

/** Ids dos contratos da COT-AI, para filtrar parcelas e recorrências pelo contrato_id. */
export async function buscarContratosCotai() {
  const { data } = await supabase.from("contratos").select("id").eq("tipo_servico", "cot_ai");
  return new Set((data || []).map((c) => c.id));
}
