import { useEffect, useState } from "react";
import { Outlet } from "react-router-dom";
import { Search } from "lucide-react";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/AppSidebar";
import { NotificationBell } from "@/components/NotificationBell";
import { CommandPalette } from "@/components/CommandPalette";
import { NegocioProvider, useNegocio } from "@/contexts/NegocioContext";

export function AppLayout() {
  return (
    <NegocioProvider>
      <AppLayoutInterno />
    </NegocioProvider>
  );
}

function AppLayoutInterno() {
  const [cmdOpen, setCmdOpen] = useState(false);
  const { negocio } = useNegocio();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((o) => !o);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  return (
    <SidebarProvider>
      <CommandPalette open={cmdOpen} onOpenChange={setCmdOpen} />
      <div className="min-h-screen flex w-full">
        <AppSidebar />
        <main className="flex-1 flex flex-col">
          <header className="h-14 flex items-center justify-between border-b border-border px-4">
            <SidebarTrigger />
            <button
              onClick={() => setCmdOpen(true)}
              className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground rounded-md border border-border px-3 py-1.5 transition-colors"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Buscar…</span>
              <kbd className="hidden sm:inline pointer-events-none rounded bg-muted px-1.5 text-[10px] font-mono">⌘K</kbd>
            </button>
            <NotificationBell />
          </header>
          {/* key: trocar de negócio remonta a página, que recarrega já filtrada */}
          <div key={negocio} className="flex-1 p-6 overflow-auto">
            <Outlet />
          </div>
        </main>
      </div>
    </SidebarProvider>
  );
}
