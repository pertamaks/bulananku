"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { AllocationTable } from "@/components/AllocationTable";
import { IncomeSection } from "@/components/IncomeSection";
import { LoanTracker } from "@/components/LoanTracker";
import { LoanHighlightCard } from "@/components/LoanHighlightCard";
import { MonthSelector } from "@/components/MonthSelector";
import { NewPeriodDialog } from "@/components/NewPeriodDialog";
import { TodoChecklist } from "@/components/TodoChecklist";
import { TodoTemplateManager } from "@/components/TodoTemplateManager";
import { formatIDR, formatMonthYear } from "@/lib/calculation";
import type { NewPeriodPayload, PeriodSnapshot, PeriodSummary } from "@/lib/types";
import type { InternalLoan, TodoTemplate } from "@/lib/types";

import { AppSidebar } from "@/components/AppSidebar";
import { SettingsView } from "@/components/SettingsView";
import { SimulationView } from "@/components/SimulationView";

export function Dashboard() {
  const searchParams = useSearchParams();
  const [activeTab, setActiveTab] = useState<"dashboard" | "kasbon" | "simulation" | "settings">("dashboard");
  const [periods, setPeriods] = useState<PeriodSummary[]>([]);
  const [currentMonthYear, setCurrentMonthYear] = useState(
    searchParams.get("month") ?? "",
  );
  const [snapshot, setSnapshot] = useState<PeriodSnapshot | null>(null);
  const [prefill, setPrefill] = useState<PeriodSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [newPeriodOpen, setNewPeriodOpen] = useState(false);
  const [templateOpen, setTemplateOpen] = useState(false);
  const [templates, setTemplates] = useState<TodoTemplate[]>([]);
  const [loans, setLoans] = useState<InternalLoan[]>([]);

  // Fall back to the latest period when the URL has no ?month= param.
  const activeMonthYear = currentMonthYear || periods[0]?.monthYear || "";

  // Guards against out-of-order responses when switching months quickly.
  const activeRequest = useRef("");

  const loadSnapshot = useCallback((monthYear: string) => {
    activeRequest.current = monthYear;
    fetch(`/api/periods/${monthYear}`, { cache: "no-store" })
      .then((response) =>
        response.json().then((data) => ({ response, data })),
      )
      .then(({ response, data }) => {
        if (activeRequest.current !== monthYear) return; // stale response
        if (!response.ok) {
          throw new Error(
            (data as { error?: string }).error ?? "Gagal memuat periode",
          );
        }
        setSnapshot(data as PeriodSnapshot);
        setError(null);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (activeRequest.current !== monthYear) return; // stale response
        setError(
          err instanceof Error ? err.message : "Gagal memuat periode",
        );
        setLoading(false);
      });
  }, []);

  const loadTemplates = useCallback(() => {
    fetch("/api/todo-template", { cache: "no-store" })
      .then((response) => response.json() as Promise<TodoTemplate[]>)
      .then((data) => setTemplates(data))
      .catch(() => { });
  }, []);

  useEffect(() => {
    loadTemplates();
  }, [loadTemplates]);

  useEffect(() => {
    fetch("/api/periods", { cache: "no-store" })
      .then((response) => response.json() as Promise<PeriodSummary[]>)
      .then((data) => {
        setPeriods(data);
        if (data.length === 0) setLoading(false); // no period to load
      })
      .catch(() => setError("Gagal memuat daftar periode"));
  }, []);

  const loadLoans = useCallback(() => {
    fetch("/api/loans", { cache: "no-store" })
      .then((response) => response.json() as Promise<InternalLoan[]>)
      .then((data) => setLoans(data))
      .catch(() => setError("Gagal memuat daftar kasbon"));
  }, []);

  useEffect(() => {
    loadLoans();
  }, [loadLoans]);

  useEffect(() => {
    if (activeMonthYear) loadSnapshot(activeMonthYear);
  }, [activeMonthYear, loadSnapshot]);

  function selectMonth(monthYear: string) {
    if (monthYear !== activeMonthYear) setLoading(true);
    setCurrentMonthYear(monthYear);
    const params = new URLSearchParams(searchParams.toString());
    params.set("month", monthYear);
    window.history.replaceState(null, "", `?${params.toString()}`);
  }

  async function openNewPeriod() {
    // Prefill from the latest period, not necessarily the one being viewed.
    const latest = periods[0];
    if (latest && latest.monthYear !== activeMonthYear) {
      const response = await fetch(`/api/periods/${latest.monthYear}`, {
        cache: "no-store",
      });
      if (response.ok) setPrefill(await response.json());
    } else {
      setPrefill(snapshot);
    }
    setNewPeriodOpen(true);
  }

  async function openTemplateManager() {
    loadTemplates();
    setTemplateOpen(true);
  }

  async function addTemplate(taskName: string) {
    const response = await fetch("/api/todo-template", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ taskName }),
    });
    const data = (await response.json()) as TodoTemplate | { error?: string };
    if (!response.ok) {
      throw new Error(
        "error" in data && data.error ? data.error : "Gagal menambah template",
      );
    }
    setTemplates((prev) => [...prev, data as TodoTemplate]);
  }

  async function renameTemplate(id: string, taskName: string) {
    const response = await fetch(`/api/todo-template/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ taskName }),
    });
    const data = (await response.json()) as TodoTemplate | { error?: string };
    if (!response.ok) {
      throw new Error(
        "error" in data && data.error ? data.error : "Gagal menyimpan",
      );
    }
    const updated = data as TodoTemplate;
    setTemplates((prev) =>
      prev.map((t) => (t.id === id ? updated : t)),
    );
  }

  async function toggleTemplateActive(id: string, isActive: boolean) {
    const response = await fetch(`/api/todo-template/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive }),
    });
    if (!response.ok) throw new Error("Gagal menyimpan");
    setTemplates((prev) =>
      prev.map((t) => (t.id === id ? { ...t, isActive } : t)),
    );
  }

  async function deleteTemplate(id: string) {
    const response = await fetch(`/api/todo-template/${id}`, {
      method: "DELETE",
    });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) throw new Error(data.error ?? "Gagal menghapus");
    setTemplates((prev) => prev.filter((t) => t.id !== id));
  }

  async function toggleTodo(id: string) {
    await fetch("/api/todos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "UPDATE", payload: { id } }),
    });
    if (activeMonthYear) loadSnapshot(activeMonthYear);
  }

  async function toggleIncomeIsDone(id: string, isDone: boolean) {
    await mutate(`/api/incomes/${id}`, "PATCH", { isDone });
  }

  async function toggleAllocationIsDone(id: string, isDone: boolean) {
    await mutate(`/api/allocations/${id}`, "PATCH", { isDone });
  }

  async function addLoan(payload: {
    sourceName: string;
    itemName: string;
    totalAmount: number;
    termMonths: number;
    monthlyInstallment: number;
  }) {
    const response = await fetch("/api/loans", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      const data = (await response.json()) as { error?: string };
      throw new Error(data.error ?? "Gagal menyimpan kasbon");
    }
    loadLoans();
  }

  async function payInstallment(id: string, options?: { amount?: number; note?: string }) {
    await fetch(`/api/loans/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "pay",
        amount: options?.amount,
        note: options?.note,
        periodMonthYear: activeMonthYear || undefined,
      }),
    });
    loadLoans();
  }

  /** PUT/PATCH/DELETE/POST helper: surface API errors, then reload the period. */
  async function mutate(path: string, method: "POST" | "PUT" | "PATCH" | "DELETE", body?: unknown) {
    const response = await fetch(path, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!response.ok) {
      const data = (await response.json()) as { error?: string };
      throw new Error(data.error ?? "Gagal menyimpan perubahan");
    }
    if (activeMonthYear) loadSnapshot(activeMonthYear);
  }

  async function saveIncomesBatch(incomes: any[]) {
    if (!activeMonthYear) return;
    await mutate(`/api/periods/${activeMonthYear}`, "PUT", { incomes });
  }

  async function saveAllocationsBatch(allocations: any[]) {
    if (!activeMonthYear) return;
    await mutate(`/api/periods/${activeMonthYear}`, "PUT", { allocations });
  }

  async function addIncome(payload: {
    title: string;
    amount: number;
    type: "INCOME" | "DEDUCTION";
    deductionType?: "PERCENTAGE" | "FIXED";
    percentageValue?: number;
    targetIncomeId?: string | null;
  }) {
    if (!snapshot) return;
    const response = await fetch("/api/incomes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        periodId: snapshot.id,
        ...payload,
      }),
    });
    if (!response.ok) {
      const data = (await response.json()) as { error?: string };
      throw new Error(data.error ?? "Gagal menambah item");
    }
    if (activeMonthYear) loadSnapshot(activeMonthYear);
  }

  async function addAllocation(payload: {
    title: string;
    group: "TABUNGAN" | "PENGELUARAN";
    allocationType: "PERCENTAGE" | "FIXED";
    percentageValue?: number;
    fixedValue?: number;
  }) {
    if (!snapshot) return;
    const amount = payload.allocationType === "FIXED" ? (payload.fixedValue ?? 0) : 0;
    const response = await fetch("/api/allocations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        periodId: snapshot.id,
        title: payload.title,
        group: payload.group,
        allocationType: payload.allocationType,
        percentageValue: payload.percentageValue ?? 0,
        amount,
      }),
    });
    if (!response.ok) {
      const data = (await response.json()) as { error?: string };
      throw new Error(data.error ?? "Gagal menambah alokasi");
    }
    if (activeMonthYear) loadSnapshot(activeMonthYear);
  }

  async function editIncome(
    id: string,
    payload: {
      title: string;
      amount: number;
      type: "INCOME" | "DEDUCTION";
      deductionType?: "PERCENTAGE" | "FIXED";
      percentageValue?: number;
      targetIncomeId?: string | null;
    },
  ) {
    await mutate(`/api/incomes/${id}`, "PATCH", payload);
  }

  async function deleteIncome(id: string) {
    await mutate(`/api/incomes/${id}`, "DELETE");
  }

  async function editAllocation(
    id: string,
    payload: {
      title: string;
      group: "TABUNGAN" | "PENGELUARAN";
      allocationType: "PERCENTAGE" | "FIXED";
      percentageValue?: number;
      fixedValue?: number;
    },
  ) {
    await mutate(`/api/allocations/${id}`, "PATCH", payload);
  }

  async function deleteAllocation(id: string) {
    await mutate(`/api/allocations/${id}`, "DELETE");
  }

  async function renameTodo(id: string, taskName: string) {
    await mutate("/api/todos", "POST", { action: "UPDATE", payload: { id, taskName } });
  }

  async function deleteTodo(id: string) {
    await mutate("/api/todos", "POST", { action: "DELETE", payload: { id } });
  }

  async function addTodo(taskName: string) {
    if (!snapshot) return;
    await mutate("/api/todos", "POST", {
      action: "ADD",
      payload: { periodId: snapshot.id, taskName },
    });
  }

  async function seedTodosFromTemplates() {
    if (!snapshot) return;
    await mutate("/api/todos", "POST", {
      action: "SEED",
      payload: { periodId: snapshot.id },
    });
  }

  async function editLoan(
    id: string,
    payload: {
      sourceName: string;
      itemName: string;
      totalAmount: number;
      termMonths: number;
      monthlyInstallment: number;
    },
  ) {
    await fetch(`/api/loans/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    loadLoans();
  }

  async function deleteLoanPayment(loanId: string, paymentId: string) {
    await fetch(`/api/loans/${loanId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "delete_payment", paymentId }),
    });
    loadLoans();
  }

  async function deleteLoan(id: string) {
    const response = await fetch(`/api/loans/${id}`, { method: "DELETE" });
    if (!response.ok) {
      const data = (await response.json()) as { error?: string };
      throw new Error(data.error ?? "Gagal menghapus kasbon");
    }
    loadLoans();
  }

  async function deletePeriod(monthYear: string) {
    const response = await fetch(`/api/periods/${monthYear}`, {
      method: "DELETE",
    });
    if (!response.ok) {
      const data = (await response.json()) as { error?: string };
      throw new Error(data.error ?? "Gagal menghapus periode");
    }
    const refreshed = (await fetch("/api/periods", {
      cache: "no-store",
    }).then((res) => res.json())) as PeriodSummary[];
    setPeriods(refreshed);
    setSnapshot(null);
    setCurrentMonthYear("");
    if (refreshed[0]) {
      selectMonth(refreshed[0].monthYear);
    } else {
      const params = new URLSearchParams(searchParams.toString());
      params.delete("month");
      window.history.replaceState(null, "", `?${params.toString()}`);
    }
  }

  function handleDeletePeriod() {
    if (!activeMonthYear) return;
    if (
      window.confirm(
        `Hapus periode ${formatMonthYear(activeMonthYear)} beserta seluruh datanya (pemasukan, alokasi, todo, dan kasbon)?`,
      )
    ) {
      void deletePeriod(activeMonthYear).catch((err: unknown) =>
        window.alert(err instanceof Error ? err.message : "Gagal menghapus periode"),
      );
    }
  }

  async function createPeriod(payload: NewPeriodPayload) {
    const response = await fetch("/api/periods", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      throw new Error(data.error ?? "Gagal membuat periode");
    }
    const refreshed = (await fetch("/api/periods", {
      cache: "no-store",
    }).then((res) => res.json())) as PeriodSummary[];
    setPeriods(refreshed);
    selectMonth(payload.monthYear);
  }

  const totalGrossIncome =
    snapshot?.incomes
      .filter((i) => i.type === "INCOME")
      .reduce((sum, i) => sum + i.amount, 0) ?? 0;
  const totalDeductions =
    snapshot?.incomes
      .filter((i) => i.type === "DEDUCTION")
      .reduce((sum, i) => sum + i.amount, 0) ?? 0;
  const tabunganTotal =
    snapshot?.allocations
      .filter((a) => a.group === "TABUNGAN")
      .reduce((sum, a) => sum + a.allocatedAmount, 0) ?? 0;
  const pengeluaranTotal =
    snapshot?.allocations
      .filter((a) => a.group === "PENGELUARAN")
      .reduce((sum, a) => sum + a.allocatedAmount, 0) ?? 0;
  // Sisa = Basis C − Σ pengeluaran = Pemasukan Bersih − Σ semua alokasi
  const unallocated =
    (snapshot?.totalNetIncome ?? 0) - tabunganTotal - pengeluaranTotal;

  // Indikator kesetaraan: Total Pemasukan Kotor == Potongan + Tabungan + Pengeluaran + Sisa (Unallocated)
  const totalAllocatedAndDeducted =
    totalDeductions + tabunganTotal + pengeluaranTotal + unallocated;
  const isBalanced =
    Math.abs(totalGrossIncome - totalAllocatedAndDeducted) < 0.01;

  const latestPeriod = periods[0];
  const latestMonthYear = latestPeriod?.monthYear;
  const latestMonthYearName = latestMonthYear ? formatMonthYear(latestMonthYear) : undefined;
  const activeMonthName = activeMonthYear ? formatMonthYear(activeMonthYear) : undefined;
  const isViewingLatest = Boolean(activeMonthYear && latestMonthYear && activeMonthYear === latestMonthYear);

  return (
    <div className="flex h-screen w-full overflow-hidden bg-slate-100/70 text-slate-800">
      <AppSidebar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        latestMonthYear={latestMonthYear}
        latestMonthYearName={latestMonthYearName}
        isViewingLatest={isViewingLatest}
        onSelectLatestPeriod={() => {
          if (latestMonthYear) {
            setActiveTab("dashboard");
            selectMonth(latestMonthYear);
          }
        }}
      />

      <div className="flex flex-1 flex-col overflow-hidden">
        {/* Mobile-only branding strip (replaces the old hamburger top bar) */}
        <div className="flex h-12 shrink-0 items-center gap-2.5 border-b border-slate-200/80 bg-white/90 px-4 backdrop-blur-md md:hidden">
          <div className="flex size-7 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
            <svg xmlns="http://www.w3.org/2000/svg" className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 12V22H4V12" /><path d="M22 7H2v5h20V7z" /><path d="M12 22V7" /><path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z" /><path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z" /></svg>
          </div>
          <span className="font-bold text-sm tracking-tight text-slate-900">Bulananku</span>
          {activeMonthName && (
            <span className="ml-auto text-xs font-medium text-slate-400">{activeMonthName}</span>
          )}
        </div>

        {/* Fixed Top Bar Header */}
        <header className="sticky top-0 z-30 flex shrink-0 flex-wrap items-center justify-between gap-4 border-b border-slate-200/80 bg-slate-100/90 px-4 py-4 backdrop-blur-md md:px-8">
          {activeTab === "dashboard" ? (
            <>
              <div>
                <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900">
                  Selamat Datang!
                </h1>
                <p className="text-xs font-medium text-slate-500">
                  Kelola dan pantau arus keuangan keluarga dengan mudah
                </p>
              </div>
              <div className="flex items-center gap-3">
                <MonthSelector
                  periods={periods}
                  currentMonthYear={activeMonthYear}
                  onSelect={selectMonth}
                  onNewPeriod={openNewPeriod}
                  onDeletePeriod={handleDeletePeriod}
                />
              </div>
            </>
          ) : activeTab === "kasbon" ? (
            <div>
              <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900">
                Kasbon Tabungan
              </h1>
              <p className="text-xs font-medium text-slate-500">
                Kelola pinjaman dari tabungan keluarga
              </p>
            </div>
          ) : activeTab === "simulation" ? (
            <div>
              <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900">
                Simulasi Keuangan
              </h1>
              <p className="text-xs font-medium text-slate-500">
                Playground perancangan &amp; eksperimen skenario alokasi dana
              </p>
            </div>
          ) : (
            <>
              <div>
                <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900">
                  Pengaturan Aplikasi
                </h1>
                <p className="text-xs font-medium text-slate-500">
                  Kelola master template to-do awal bulan dan preferensi sistem
                </p>
              </div>
            </>
          )}
        </header>

        {/* Scrollable Dashboard Body with Inner Edge Fade Blur Mask */}
        <main className="flex-1 overflow-y-auto no-scrollbar p-4 md:p-8 pt-4 pb-20 md:pb-8 [mask-image:linear-gradient(to_bottom,transparent_0%,black_16px,black_calc(100%-16px),transparent_100%)]">
          <div className="space-y-6">
            {activeTab === "settings" ? (
              <SettingsView
                templates={templates}
                onAdd={addTemplate}
                onRename={renameTemplate}
                onToggleActive={toggleTemplateActive}
                onDelete={deleteTemplate}
              />
            ) : activeTab === "kasbon" ? (
              <LoanTracker
                loans={loans}
                savingsBuckets={
                  snapshot?.allocations
                    .filter((a) => a.group === "TABUNGAN")
                    .map((a) => a.title) ?? []
                }
                onAddLoan={addLoan}
                onPayInstallment={payInstallment}
                onEditLoan={editLoan}
                onDeletePayment={deleteLoanPayment}
                onDeleteLoan={deleteLoan}
              />
            ) : activeTab === "simulation" ? (
              <SimulationView
                latestSnapshot={snapshot || prefill}
                onApplyToNewPeriod={(simData) => {
                  if (simData.incomes && simData.allocationSettings) {
                    const syntheticSnapshot: PeriodSnapshot = {
                      id: "sim-prefill",
                      monthYear: activeMonthYear || "2026-09",
                      totalNetIncome: 0,
                      createdAt: new Date().toISOString(),
                      updatedAt: new Date().toISOString(),
                      incomes: simData.incomes.map((i, idx) => ({
                        id: `sim-inc-${idx}`,
                        periodId: "sim-prefill",
                        title: i.title,
                        amount: i.amount,
                        type: i.type,
                        deductionType: i.deductionType || "FIXED",
                        percentageValue: i.percentageValue ?? null,
                        targetIncomeId: i.targetIncomeId ?? null,
                        isDone: false,
                      })),
                      allocations: simData.allocationSettings.map((a, idx) => ({
                        id: `sim-alloc-${idx}`,
                        periodId: "sim-prefill",
                        title: a.title,
                        group: a.group,
                        allocationType: a.allocationType,
                        percentageValue: a.percentageValue ?? null,
                        allocatedAmount: a.fixedValue ?? 0,
                        isDone: false,
                      })),
                      todos: [],
                    };
                    setPrefill(syntheticSnapshot);
                    setNewPeriodOpen(true);
                  }
                }}
              />
            ) : (
              <>
                {error && (
                  <Card className="border-red-200 bg-red-50">
                    <CardContent className="py-4 text-sm text-red-600">
                      {error}
                    </CardContent>
                  </Card>
                )}

                {loading ? (
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Skeleton key={i} className="h-32 rounded-2xl" />
                    ))}
                  </div>
                ) : !snapshot ? (
                  <Card className="rounded-3xl border-dashed">
                    <CardContent className="flex flex-col items-center gap-4 py-16">
                      <p className="text-slate-500">
                        Belum ada periode. Mulai dengan membuat bulan pertama.
                      </p>
                      <Button className="rounded-full bg-violet-600 hover:bg-violet-700" onClick={openNewPeriod}>
                        Buat Periode Pertama
                      </Button>
                    </CardContent>
                  </Card>
                ) : (
                  <>
                    {/* 2-Row Optimized Cards Grid for Desktop */}
                    <div className="space-y-4">
                      {/* Row 1: Total Pemasukan | Total Potongan | Pemasukan Bersih */}
                      <div className="grid gap-4 grid-cols-1 sm:grid-cols-3">
                        {/* Card 1: Total Pemasukan Kotor */}
                        <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 text-slate-900 shadow-sm transition-all hover:shadow-md min-w-0">
                          <div className="flex items-center justify-between gap-1">
                            <p className="text-xs font-semibold text-slate-500">Total Pemasukan</p>
                            <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                              Kotor
                            </span>
                          </div>
                          <div className="my-2">
                            <p className="text-xl sm:text-2xl font-bold tabular-nums tracking-tight text-slate-900">
                              {formatIDR(totalGrossIncome)}
                            </p>
                          </div>
                          <p className="text-[11px] text-slate-400">Semua Item</p>
                        </div>

                        {/* Card 2: Total Potongan */}
                        <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 text-slate-900 shadow-sm transition-all hover:shadow-md min-w-0">
                          <div className="flex items-center justify-between gap-1">
                            <p className="text-xs font-semibold text-slate-500">Total Potongan</p>
                            <span className="shrink-0 rounded-full bg-red-50 px-2.5 py-0.5 text-[10px] font-bold text-red-600">
                              Deduction
                            </span>
                          </div>
                          <div className="my-2">
                            <p className="text-xl sm:text-2xl font-bold tabular-nums tracking-tight text-red-500">
                              {formatIDR(totalDeductions)}
                            </p>
                          </div>
                          <p className="text-[11px] text-slate-400">Dipotong dari Pemasukan</p>
                        </div>

                        {/* Card 3: Pemasukan Bersih */}
                        <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 text-slate-900 shadow-sm transition-all hover:shadow-md min-w-0">
                          <div className="flex items-center justify-between gap-1">
                            <p className="text-xs font-semibold text-slate-500">Pemasukan Bersih</p>
                            <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
                              Net
                            </span>
                          </div>
                          <div className="my-2">
                            <p className="text-xl sm:text-2xl font-bold tabular-nums tracking-tight text-emerald-600">
                              {formatIDR(snapshot.totalNetIncome)}
                            </p>
                          </div>
                          <p className="text-[11px] text-slate-400">Pasca Potongan</p>
                        </div>
                      </div>

                      {/* Row 2: Total Tabungan | Total Pengeluaran | Sisa Uang */}
                      <div className="grid gap-4 grid-cols-1 sm:grid-cols-3">
                        {/* Card 4: Total Tabungan */}
                        <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 text-slate-900 shadow-sm transition-all hover:shadow-md min-w-0">
                          <div className="flex items-center justify-between gap-1">
                            <p className="text-xs font-semibold text-slate-500">Total Tabungan</p>
                            <span className="shrink-0 rounded-full bg-blue-50 px-2.5 py-0.5 text-[10px] font-bold text-blue-700">
                              Alokasi
                            </span>
                          </div>
                          <div className="my-2">
                            <p className="text-xl sm:text-2xl font-bold tabular-nums tracking-tight text-slate-900">
                              {formatIDR(tabunganTotal)}
                            </p>
                          </div>
                          <p className="text-[11px] text-slate-400">Grup Tabungan</p>
                        </div>

                        {/* Card 5: Total Pengeluaran */}
                        <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 text-slate-900 shadow-sm transition-all hover:shadow-md min-w-0">
                          <div className="flex items-center justify-between gap-1">
                            <p className="text-xs font-semibold text-slate-500">Total Pengeluaran</p>
                            <span className="shrink-0 rounded-full bg-amber-50 px-2.5 py-0.5 text-[10px] font-bold text-amber-700">
                              Rutin
                            </span>
                          </div>
                          <div className="my-2">
                            <p className="text-xl sm:text-2xl font-bold tabular-nums tracking-tight text-slate-900">
                              {formatIDR(pengeluaranTotal)}
                            </p>
                          </div>
                          <p className="text-[11px] text-slate-400">Grup Pos Pengeluaran Bulanan</p>
                        </div>

                        {/* Card 6: Sisa Uang */}
                        <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 text-slate-900 shadow-sm transition-all hover:shadow-md min-w-0">
                          <div className="flex items-center justify-between gap-1">
                            <p className="text-xs font-semibold text-slate-500">Sisa Uang</p>
                            <span className="shrink-0 rounded-full bg-indigo-50 px-2.5 py-0.5 text-[10px] font-bold text-indigo-700">
                              Free Cash
                            </span>
                          </div>
                          <div className="my-2">
                            <p className="text-xl sm:text-2xl font-bold tabular-nums tracking-tight text-indigo-600">
                              {formatIDR(unallocated)}
                            </p>
                          </div>
                          <p className="text-[11px] text-slate-400">Belum Teralokasi</p>
                        </div>
                      </div>
                    </div>

                    {/* Balance Status Banner */}
                    <div
                      className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-5 py-3 text-xs font-medium shadow-sm transition-all ${isBalanced
                        ? "border-slate-200/80 bg-white text-slate-800"
                        : "border-amber-200 bg-amber-50 text-amber-900"
                        }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <span className={`flex size-5 items-center justify-center rounded-full text-[11px] font-bold ${isBalanced ? "bg-emerald-600 text-white" : "bg-amber-600 text-white"}`}>
                          {isBalanced ? "✓" : "!"}
                        </span>
                        <div>
                          <p className="font-semibold text-xs text-slate-900">
                            {isBalanced ? "Status Kesetaraan: Sesuai (Balanced)" : "Status Kesetaraan: Tidak Seimbang"}
                          </p>
                        </div>
                      </div>
                      <div className="rounded-lg bg-slate-100 px-3 py-1 font-mono text-[11px] font-medium text-slate-700">
                        {formatIDR(totalGrossIncome)} = {formatIDR(totalDeductions)} +{" "}
                        {formatIDR(tabunganTotal)} + {formatIDR(pengeluaranTotal)} +{" "}
                        {formatIDR(unallocated)}
                      </div>
                    </div>

                    <div className="grid gap-6 lg:grid-cols-3">
                      <div className="space-y-6 lg:col-span-2">
                        <IncomeSection
                          incomes={snapshot.incomes}
                          totalNetIncome={snapshot.totalNetIncome}
                          onToggleIsDone={toggleIncomeIsDone}
                          onSaveBatch={saveIncomesBatch}
                          onAdd={addIncome}
                          onEdit={editIncome}
                          onDelete={deleteIncome}
                        />
                        <AllocationTable
                          allocations={snapshot.allocations}
                          onToggleIsDone={toggleAllocationIsDone}
                          onSaveBatch={saveAllocationsBatch}
                          onAdd={addAllocation}
                          onEdit={editAllocation}
                          onDelete={deleteAllocation}
                        />
                      </div>
                      <div className="space-y-6">
                        <TodoChecklist
                          todos={snapshot.todos}
                          onToggle={toggleTodo}
                          onRename={renameTodo}
                          onDelete={deleteTodo}
                          onAdd={addTodo}
                          onSeedFromTemplates={seedTodosFromTemplates}
                          hasActiveTemplates={templates.some((t) => t.isActive)}
                        />
                        <LoanHighlightCard
                          loans={loans}
                          onNavigate={() => setActiveTab("kasbon")}
                        />
                      </div>
                    </div>
                  </>
                )}
              </>
            )}
          </div>
        </main>

        {newPeriodOpen && (
          <NewPeriodDialog
            onOpenChange={setNewPeriodOpen}
            previous={prefill ?? snapshot}
            activeLoans={loans}
            onCreate={createPeriod}
          />
        )}

        {templateOpen && (
          <TodoTemplateManager
            onOpenChange={setTemplateOpen}
            templates={templates}
            onAdd={addTemplate}
            onRename={renameTemplate}
            onToggleActive={toggleTemplateActive}
            onDelete={deleteTemplate}
          />
        )}
      </div>
    </div>
  );
}
