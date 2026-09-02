"use client";

import { Calculator, HandCoins, LayoutDashboard, Settings, Wallet } from "lucide-react";
import { useState } from "react";

type Props = {
  activeTab: "dashboard" | "kasbon" | "simulation" | "settings";
  onTabChange: (tab: "dashboard" | "kasbon" | "simulation" | "settings") => void;
  latestMonthYear?: string;
  latestMonthYearName?: string;
  isViewingLatest?: boolean;
  onSelectLatestPeriod?: () => void;
};

export function AppSidebar({
  activeTab,
  onTabChange,
  latestMonthYearName,
  isViewingLatest = true,
  onSelectLatestPeriod,
}: Props) {
  const [isCollapsed, setIsCollapsed] = useState(false);

  const navItems = [
    {
      id: "dashboard" as const,
      label: "Beranda",
      icon: LayoutDashboard,
    },
    {
      id: "kasbon" as const,
      label: "Kasbon",
      icon: HandCoins,
    },
    {
      id: "simulation" as const,
      label: "Simulasi",
      icon: Calculator,
    },
    {
      id: "settings" as const,
      label: "Pengaturan",
      icon: Settings,
    },
  ];

  return (
    <>
      {/* ── DESKTOP SIDEBAR (md and above) ── */}
      <aside
        className={`hidden md:flex flex-col bg-slate-950 text-slate-300 transition-all duration-300 ease-in-out ${isCollapsed ? "w-16" : "w-52"
          }`}
      >
        {/* Brand Header */}
        <div className="flex h-20 items-center justify-between px-4 border-b border-slate-800/80">
          <div className={`flex items-center gap-3 ${isCollapsed ? "justify-center w-full" : ""}`}>
            <button
              type="button"
              onClick={() => setIsCollapsed(!isCollapsed)}
              className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-md shadow-emerald-600/20 transition-transform duration-200 hover:scale-105 active:scale-95 cursor-pointer"
              title={isCollapsed ? "Perluas Sidebar" : "Ciutkan Sidebar"}
            >
              <Wallet className="size-5" />
            </button>
            {!isCollapsed && (
              <div>
                <h2 className="text-lg font-bold tracking-tight text-white">Bulananku</h2>
                <p className="text-[11px] font-medium text-slate-400">
                  Keuangan Rumah Tangga
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Navigation Items */}
        <nav className="flex-1 space-y-1.5 px-3 py-6">
          {!isCollapsed && (
            <div className="px-3 pb-2 text-[10px] font-bold tracking-widest text-slate-400 uppercase">
              Menu Utama
            </div>
          )}
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                title={isCollapsed ? item.label : undefined}
                onClick={() => onTabChange(item.id)}
                className={`flex w-full items-center gap-3.5 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all duration-200 border border-transparent outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50 ${isCollapsed ? "justify-center px-0 rounded-xl" : ""
                  } ${isActive
                    ? "bg-slate-800/90 text-white font-semibold shadow-sm border-slate-700/60"
                    : "text-slate-400 hover:bg-slate-900 hover:text-slate-200"
                  }`}
              >
                <Icon className={`size-4.5 shrink-0 ${isActive ? "text-emerald-400" : "text-slate-400"}`} />
                {!isCollapsed && <span>{item.label}</span>}
              </button>
            );
          })}
        </nav>

        {/* Footer / Active Period Badge (Clickable to jump to latest period) */}
        {latestMonthYearName && (
          <div className="p-3 border-t border-slate-800/80">
            <button
              type="button"
              onClick={onSelectLatestPeriod}
              title={
                !isViewingLatest
                  ? `Kembali ke periode aktif: ${latestMonthYearName}`
                  : `Periode Aktif: ${latestMonthYearName}`
              }
              className={`w-full text-left rounded-xl p-3 text-xs border transition-all duration-200 cursor-pointer ${
                !isViewingLatest
                  ? "bg-emerald-950/40 border-emerald-500/40 hover:bg-emerald-900/50 hover:border-emerald-400 text-emerald-300 shadow-xs"
                  : "bg-slate-900/90 border-slate-800 hover:bg-slate-900 hover:border-slate-700 text-slate-300"
              } ${isCollapsed ? "text-center px-1" : ""}`}
            >
              {!isCollapsed ? (
                <>
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-slate-400 text-[10px] uppercase font-bold tracking-wider">
                      Periode Aktif
                    </span>
                    {!isViewingLatest && (
                      <span className="inline-block size-2 rounded-full bg-emerald-400 animate-pulse" title="Klik untuk kembali" />
                    )}
                  </div>
                  <p className="font-semibold text-white mt-1 text-xs truncate">
                    {latestMonthYearName}
                  </p>
                  {!isViewingLatest && (
                    <p className="text-[10px] text-emerald-400 mt-1 font-medium flex items-center gap-1">
                      <span>Buka periode ini &rarr;</span>
                    </p>
                  )}
                </>
              ) : (
                <div className="flex flex-col items-center">
                  {!isViewingLatest && (
                    <span className="size-1.5 rounded-full bg-emerald-400 mb-1" />
                  )}
                  <span className="font-semibold text-[10px] text-slate-300">
                    {latestMonthYearName.split(" ")[0]?.slice(0, 3)}
                  </span>
                </div>
              )}
            </button>
          </div>
        )}
      </aside>

      {/* ── MOBILE BOTTOM TAB BAR (below md) ── */}
      <nav className="fixed bottom-0 left-0 right-0 z-50 flex h-16 items-stretch border-t border-slate-200/80 bg-white/95 backdrop-blur-md shadow-[0_-4px_24px_rgba(0,0,0,0.06)] md:hidden">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onTabChange(item.id)}
              className={`flex flex-1 flex-col items-center justify-center gap-1 transition-all duration-200 ${isActive ? "text-emerald-600" : "text-slate-400"
                }`}
            >
              <div className={`flex items-center justify-center rounded-xl transition-all duration-200 ${isActive ? "bg-emerald-50 px-4 py-1" : "px-4 py-1"
                }`}>
                <Icon className={`size-5 ${isActive ? "text-emerald-600" : "text-slate-400"}`} />
              </div>
              <span className={`text-[11px] font-semibold leading-none ${isActive ? "text-emerald-600" : "text-slate-400"
                }`}>
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
