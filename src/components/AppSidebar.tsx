import {
  LayoutDashboard, Users, MessageSquare, FileText, DollarSign, LogOut,
  KeyRound, CheckSquare, DatabaseBackup, Webhook, BarChart2, Zap,
  CalendarDays, ScrollText, BrainCircuit, Target, Sun, Activity, Landmark, Megaphone, Radar, Clapperboard, Truck,
  ChevronDown, Check, Contact,
} from "lucide-react";
import logoVision from "@/assets/logo_vision_transparent_transparent.png";
import emblemaCotai from "@/assets/emblema_cotai.png";
import { NavLink } from "@/components/NavLink";
import { useNegocio, type NegocioFiltro } from "@/contexts/NegocioContext";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { supabase } from "@/integrations/supabase/client";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarHeader,
  SidebarFooter,
} from "@/components/ui/sidebar";

const mainItems = [
  { title: "Hoje", url: "/", icon: Sun },
  { title: "Dashboard", url: "/dashboard", icon: LayoutDashboard },
  { title: "CRM", url: "/crm", icon: Users },
  { title: "Prospecção", url: "/prospeccao", icon: Target },
  { title: "Comunicações", url: "/comunicacoes", icon: MessageSquare },
  { title: "Conteúdo", url: "/conteudo", icon: Clapperboard },
  { title: "Propostas", url: "/propostas", icon: ScrollText },
  { title: "Contratos", url: "/contratos", icon: FileText },
  { title: "Financeiro", url: "/financeiro", icon: DollarSign },
  { title: "Tarefas", url: "/tarefas", icon: CheckSquare },
  { title: "Reuniões", url: "/reunioes", icon: CalendarDays },
];

// Só aparecem com a COT-AI selecionada no topo (dados que existem apenas no produto)
const cotaiItems = [
  { title: "Clientes", url: "/cotai/clientes", icon: Truck },
  { title: "Contatos", url: "/cotai/contatos", icon: Contact },
];

function NomeCotai({ className = "" }: { className?: string }) {
  return <span className={`font-extrabold tracking-tight ${className}`}>COT<span className="text-[#d9a406]">-</span>AI</span>;
}

const OPCOES: { id: NegocioFiltro; titulo: string; dica: string }[] = [
  { id: "vision_ai", titulo: "Vision AI", dica: "Agência" },
  { id: "cotai", titulo: "COT-AI", dica: "Produto" },
  { id: "todos", titulo: "Todos", dica: "Os 2 negócios somados" },
];

// Logo + nome no topo da sidebar; a setinha abre a troca de negócio.
function SeletorNegocio() {
  const { negocio, setNegocio } = useNegocio();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="flex items-center gap-2.5 w-full rounded-md -mx-1 px-1 py-1 hover:bg-sidebar-accent transition-colors text-left">
          {negocio === "cotai" ? (
            <>
              <img src={emblemaCotai} alt="COT-AI" className="h-8 w-8 object-contain" />
              <NomeCotai className="text-lg" />
            </>
          ) : (
            <>
              <img src={logoVision} alt="Vision AI" className="h-8 w-8 object-contain" />
              <span className="text-lg font-bold gradient-primary-text">Vision AI</span>
              {negocio === "todos" && (
                <span className="text-[10px] font-medium uppercase tracking-wider rounded bg-muted px-1.5 py-0.5 text-muted-foreground">todos</span>
              )}
            </>
          )}
          <ChevronDown className="h-4 w-4 ml-auto text-muted-foreground shrink-0" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56">
        {OPCOES.map((o, i) => (
          <div key={o.id}>
            {i === 2 && <DropdownMenuSeparator />}
            <DropdownMenuItem onClick={() => setNegocio(o.id)} className="gap-2.5 cursor-pointer">
              {o.id === "cotai"
                ? <img src={emblemaCotai} alt="" className="h-6 w-6 object-contain" />
                : o.id === "vision_ai"
                  ? <img src={logoVision} alt="" className="h-6 w-6 object-contain" />
                  : (
                    <span className="relative h-6 w-6 shrink-0">
                      <img src={logoVision} alt="" className="absolute left-0 top-0 h-4 w-4 object-contain" />
                      <img src={emblemaCotai} alt="" className="absolute right-0 bottom-0 h-4 w-4 object-contain" />
                    </span>
                  )}
              <div className="flex-1">
                <p className="text-sm font-medium">{o.id === "cotai" ? <NomeCotai /> : o.titulo}</p>
                <p className="text-[11px] text-muted-foreground">{o.dica}</p>
              </div>
              {negocio === o.id && <Check className="h-4 w-4 text-primary" />}
            </DropdownMenuItem>
          </div>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const analyticsItems = [
  { title: "Conselho", url: "/conselho", icon: Landmark },
  { title: "Métricas", url: "/metricas", icon: BrainCircuit },
  { title: "Anúncios", url: "/anuncios", icon: Megaphone },
  { title: "Radar de Mercado", url: "/radar", icon: Radar },
  { title: "Relatórios", url: "/relatorios", icon: BarChart2 },
];

const configItems = [
  { title: "Automações", url: "/configuracoes/automacoes", icon: Zap },
  { title: "Credenciais", url: "/configuracoes/credenciais", icon: KeyRound },
  { title: "Integrações", url: "/configuracoes/integracoes", icon: Webhook },
  { title: "Backup", url: "/configuracoes/backup", icon: DatabaseBackup },
  { title: "Saúde", url: "/configuracoes/saude", icon: Activity },
];

export function AppSidebar() {
  const { negocio } = useNegocio();
  // Com a COT-AI no topo, Clientes e Contatos entram logo depois do CRM
  const itens = negocio === "cotai"
    ? [...mainItems.slice(0, 3), ...cotaiItems, ...mainItems.slice(3)]
    : mainItems;

  const handleLogout = async () => {
    await supabase.auth.signOut();
  };

  const linkClass = "hover:bg-sidebar-accent";
  const activeLinkClass = "bg-sidebar-accent text-primary font-medium";

  return (
    <Sidebar>
      <SidebarHeader className="p-4 border-b border-border">
        <SeletorNegocio />
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {itens.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton asChild>
                    <NavLink to={item.url} end={item.url === "/"} className={linkClass} activeClassName={activeLinkClass}>
                      <item.icon className="h-4 w-4" />
                      <span>{item.title}</span>
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel className="text-[10px] text-muted-foreground/60 uppercase tracking-wider px-2">Análise</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {analyticsItems.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton asChild>
                    <NavLink to={item.url} className={linkClass} activeClassName={activeLinkClass}>
                      <item.icon className="h-4 w-4" />
                      <span>{item.title}</span>
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel className="text-[10px] text-muted-foreground/60 uppercase tracking-wider px-2">Configurações</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {configItems.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton asChild>
                    <NavLink to={item.url} className={linkClass} activeClassName={activeLinkClass}>
                      <item.icon className="h-4 w-4" />
                      <span>{item.title}</span>
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="border-t border-border">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton onClick={handleLogout} className="text-muted-foreground hover:text-destructive">
              <LogOut className="h-4 w-4" />
              <span>Sair</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
