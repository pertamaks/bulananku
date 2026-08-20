"use client";

import { LayoutDashboard, Settings, Wallet, Menu, X, ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";

type Props = {
  activeTab: "dashboard" | "settings";
  onTabChange: (tab: "dashboard" | "settings") => void;
  activeMonthYearName?: string;
};

export function AppSidebar({
  activeTab,
  onTabChange,
  activeMonthYearName,
}: Props) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);

  const navItems = [
    {
      id: "dashboard" as const,
      label: "Beranda",
      icon: LayoutDashboard,
    },
    {
      id: "settings" as const,
      label: "Pengaturan",
      icon: Settings,
    },
  ];

  return (
    <>
      {/* Mobile Header Bar & Hamburger Toggle */}
      <div className="fixed top-0 left-0 right-0 z-50 flex h-14 items-center justify-between border-b border-slate-800 bg-slate-950 px-4 text-white shadow-sm md:hidden">
        <div className="flex items-center gap-2.5">
          <div className="flex size-8 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
            <Wallet className="size-4" />
          </div>
          <span className="font-bold tracking-tight text-white">bulananku</span>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="size-9 text-slate-300 hover:bg-slate-800 hover:text-white"
          aria-label="Toggle menu"
          onClick={() => setMobileOpen(!mobileOpen)}
        >
          {mobileOpen ? <X className="size-5" /> : <Menu className="size-5" />}
        </Button>
      </div>

      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm md:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar Container - Slim Frameless Layout */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex flex-col bg-slate-950 text-slate-300 transition-all duration-300 ease-in-out md:static ${
          mobileOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
        } ${isCollapsed ? "md:w-16" : "w-52"}`}
      >
        {/* Brand Header */}
        <div className="flex h-20 items-center justify-between px-5 border-b border-slate-800/80">
          <div className={`flex items-center gap-3 ${isCollapsed ? "justify-center w-full" : ""}`}>
            <div className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-md shadow-emerald-600/20">
              <Wallet className="size-5" />
            </div>
            {!isCollapsed && (
              <div>
                <h2 className="text-lg font-bold tracking-tight text-white">bulananku</h2>
                <p className="text-[11px] font-medium text-slate-400">
                  Keuangan Rumah Tangga
                </p>
              </div>
            )}
          </div>

          {/* Desktop Collapse Toggle Button */}
          <Button
            variant="ghost"
            size="icon"
            className="hidden size-7 text-slate-400 hover:bg-slate-800 hover:text-white md:flex"
            onClick={() => setIsCollapsed(!isCollapsed)}
            title={isCollapsed ? "Perluas Sidebar" : "Ciutkan Sidebar"}
          >
            {isCollapsed ? <ChevronRight className="size-4" /> : <ChevronLeft className="size-4" />}
          </Button>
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
                onClick={() => {
                  onTabChange(item.id);
                  setMobileOpen(false);
                }}
                className={`flex w-full items-center gap-3.5 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all duration-200 ${
                  isCollapsed ? "justify-center px-0 rounded-xl" : ""
                } ${
                  isActive
                    ? "bg-slate-800/90 text-white font-semibold shadow-sm border border-slate-700/60"
                    : "text-slate-400 hover:bg-slate-900 hover:text-slate-200"
                }`}
              >
                <Icon className={`size-4.5 shrink-0 ${isActive ? "text-emerald-400" : "text-slate-400"}`} />
                {!isCollapsed && <span>{item.label}</span>}
              </button>
            );
          })}
        </nav>

        {/* Footer / Active Period Badge */}
        {activeMonthYearName && (
          <div className="p-4 border-t border-slate-800/80">
            <div className={`rounded-xl bg-slate-900/90 p-3 text-xs border border-slate-800 ${isCollapsed ? "text-center" : ""}`}>
              {!isCollapsed ? (
                <>
                  <p className="text-slate-400 text-[11px]">Periode Aktif:</p>
                  <p className="font-semibold text-white mt-0.5">{activeMonthYearName}</p>
                </>
              ) : (
                <span className="font-semibold text-[10px] text-slate-400" title={`Periode: ${activeMonthYearName}`}>
                  {activeMonthYearName.split(" ")[0]?.slice(0, 3)}
                </span>
              )}
            </div>
          </div>
        )}
      </aside>
    </>
  );
}
