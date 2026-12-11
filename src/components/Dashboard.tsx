"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { StatCard } from "@/components/ui/stat-card";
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
import { ThemeToggle } from "@/components/ThemeToggle";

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
    <div className="flex h-screen w-full overflow-hidden bg-background text-foreground">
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
        {/* Mobile-only branding strip */}
        <div className="flex h-12 shrink-0 items-center gap-2.5 border-b border-border bg-card/95 px-4 backdrop-blur-sm md:hidden">
          <div className="flex size-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <svg xmlns="http://www.w3.org/2000/svg" className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 12V22H4V12" /><path d="M22 7H2v5h20V7z" /><path d="M12 22V7" /><path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z" /><path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z" /></svg>
          </div>
          <span className="font-semibold text-sm tracking-tight text-foreground">Bulananku</span>
          <div className="ml-auto flex items-center gap-2">
            {activeMonthName && (
              <span className="text-xs font-medium text-muted-foreground">{activeMonthName}</span>
            )}
            <ThemeToggle compact />
          </div>
        </div>

        {/* Fixed Top Bar Header */}
        <header className="sticky top-0 z-30 flex shrink-0 flex-wrap items-center justify-between gap-4 border-b border-border bg-background/95 px-4 py-3.5 backdrop-blur-sm md:px-8">
          {activeTab === "dashboard" ? (
            <>
              <div>
                <h1 className="text-lg sm:text-xl font-semibold tracking-tight text-foreground">
                  Ringkasan Bulanan
                </h1>
                <p className="text-xs text-muted-foreground">
                  Kelola dan pantau arus keuangan keluarga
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
              <h1 className="text-lg sm:text-xl font-semibold tracking-tight text-foreground">
                Kasbon Tabungan
              </h1>
              <p className="text-xs text-muted-foreground">
                Kelola pinjaman dari tabungan keluarga
              </p>
            </div>
          ) : activeTab === "simulation" ? (
            <div>
              <h1 className="text-lg sm:text-xl font-semibold tracking-tight text-foreground">
                Simulasi Keuangan
              </h1>
              <p className="text-xs text-muted-foreground">
                Eksperimen skenario alokasi dana
              </p>
            </div>
          ) : (
            <>
              <div>
                <h1 className="text-lg sm:text-xl font-semibold tracking-tight text-foreground">
                  Pengaturan
                </h1>
                <p className="text-xs text-muted-foreground">
                  Kelola template to-do awal bulan dan preferensi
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
                    <CardContent className="py-4 text-sm text-destructive">
                      {error}
                    </CardContent>
                  </Card>
                )}

                {loading ? (
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Skeleton key={i} className="h-28 rounded-lg" />
                    ))}
                  </div>
                ) : !snapshot ? (
                  <Card className="border-dashed">
                    <CardContent className="flex flex-col items-center gap-4 py-16">
                      <p className="text-muted-foreground">
                        Belum ada periode. Mulai dengan membuat bulan pertama.
                      </p>
                      <Button onClick={openNewPeriod}>
                        Buat Periode Pertama
                      </Button>
                    </CardContent>
                  </Card>
                ) : (
                  <>
                    {/* 2-Row Optimized Cards Grid for Desktop */}
                    <div className="space-y-3">
                      {/* Row 1: Total Pemasukan | Total Potongan | Pemasukan Bersih */}
                      <div className="grid gap-3 grid-cols-1 sm:grid-cols-3">
                        <StatCard
                          label="Total Pemasukan"
                          tag="Kotor"
                          value={formatIDR(totalGrossIncome)}
                          sublabel="Semua Item"
                        />
                        <StatCard
                          label="Total Potongan"
                          tag="Deduction"
                          tone="destructive"
                          value={formatIDR(totalDeductions)}
                          sublabel="Dipotong dari Pemasukan"
                        />
                        <StatCard
                          label="Pemasukan Bersih"
                          tag="Net"
                          tone="primary"
                          value={formatIDR(snapshot.totalNetIncome)}
                          sublabel="Pasca Potongan"
                        />
                      </div>

                      {/* Row 2: Total Tabungan | Total Pengeluaran | Sisa Uang */}
                      <div className="grid gap-3 grid-cols-1 sm:grid-cols-3">
                        <StatCard
                          label="Total Tabungan"
                          tag="Alokasi"
                          value={formatIDR(tabunganTotal)}
                          sublabel="Grup Tabungan"
                        />
                        <StatCard
                          label="Total Pengeluaran"
                          tag="Rutin"
                          value={formatIDR(pengeluaranTotal)}
                          sublabel="Grup Pos Pengeluaran Bulanan"
                        />
                        <StatCard
                          label="Sisa Uang"
                          tag="Free Cash"
                          value={formatIDR(unallocated)}
                          sublabel="Belum Teralokasi"
                        />
                      </div>
                    </div>

                    {/* Balance Status Banner */}
                    <div
                      className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-xs ${isBalanced
                        ? "border-border bg-card text-foreground"
                        : "border-destructive/30 bg-destructive/5 text-destructive"
                        }`}
                    >
                      <div className="flex items-center gap-2">
                        <span className={`flex size-4 items-center justify-center rounded-sm text-[10px] font-semibold ${isBalanced ? "bg-primary text-primary-foreground" : "bg-destructive text-white"}`}>
                          {isBalanced ? "✓" : "!"}
                        </span>
                        <p className="font-medium text-xs">
                          {isBalanced ? "Status Kesetaraan: Sesuai (Balanced)" : "Status Kesetaraan: Tidak Seimbang"}
                        </p>
                      </div>
                      <div className="rounded-sm bg-secondary px-2.5 py-1 font-mono text-[11px] tabular-nums text-secondary-foreground">
                        {formatIDR(totalGrossIncome)} = {formatIDR(totalDeductions)} +{" "}
                        {formatIDR(tabunganTotal)} + {formatIDR(pengeluaranTotal)} +{" "}
                        {formatIDR(unallocated)}
                      </div>
                    </div>

                    <div className="grid gap-6 lg:grid-cols-3">
                      <div className="space-y-6 lg:col-span-2 min-w-0">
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
