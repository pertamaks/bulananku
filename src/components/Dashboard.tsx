"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { AllocationTable } from "@/components/AllocationTable";
import { IncomeSection } from "@/components/IncomeSection";
import { LoanTracker } from "@/components/LoanTracker";
import { MonthSelector } from "@/components/MonthSelector";
import { NewPeriodDialog } from "@/components/NewPeriodDialog";
import { TodoChecklist } from "@/components/TodoChecklist";
import { TodoTemplateManager } from "@/components/TodoTemplateManager";
import { formatIDR, formatMonthYear } from "@/lib/calculation";
import type { NewPeriodPayload, PeriodSnapshot, PeriodSummary } from "@/lib/types";
import type { InternalLoan, TodoTemplate } from "@prisma/client";
import { ListChecks } from "lucide-react";

export function Dashboard() {
  const searchParams = useSearchParams();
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
        setSnapshot(data);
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

  useEffect(() => {
    fetch("/api/periods", { cache: "no-store" })
      .then((response) => response.json())
      .then((data: PeriodSummary[]) => {
        setPeriods(data);
        if (data.length === 0) setLoading(false); // no period to load
      })
      .catch(() => setError("Gagal memuat daftar periode"));
  }, []);

  const loadLoans = useCallback(() => {
    fetch("/api/loans", { cache: "no-store" })
      .then((response) => response.json())
      .then((data: InternalLoan[]) => setLoans(data))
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
    try {
      const response = await fetch("/api/todo-template", { cache: "no-store" });
      if (response.ok) setTemplates(await response.json());
    } catch {
      // dialog still opens; list may be empty
    }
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
    await fetch(`/api/todos/${id}`, { method: "PATCH" });
    if (activeMonthYear) loadSnapshot(activeMonthYear);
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

  async function payInstallment(id: string) {
    await fetch(`/api/loans/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "pay" }),
    });
    loadLoans();
  }

  /** PATCH/DELETE helper: surface API errors, then reload the period. */
  async function mutate(path: string, method: "PATCH" | "DELETE", body?: unknown) {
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
    await mutate(`/api/todos/${id}`, "PATCH", { taskName });
  }

  async function deleteTodo(id: string) {
    await mutate(`/api/todos/${id}`, "DELETE");
  }

  async function editLoan(
    id: string,
    payload: {
      sourceName: string;
      itemName: string;
      totalAmount: number;
      termMonths: number;
      monthlyInstallment: number;
      paidMonths: number;
    },
  ) {
    await fetch(`/api/loans/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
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
    const refreshed = await fetch("/api/periods", {
      cache: "no-store",
    }).then((res) => res.json());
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
    const refreshed = await fetch("/api/periods", {
      cache: "no-store",
    }).then((res) => res.json());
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

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">bulananku</h1>
          <p className="text-sm text-muted-foreground">
            Manajemen keuangan rumah tangga
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={openTemplateManager}>
            <ListChecks className="size-4" /> To-Do Awal Bulan
          </Button>
          <MonthSelector
            periods={periods}
            currentMonthYear={activeMonthYear}
            onSelect={selectMonth}
            onNewPeriod={openNewPeriod}
            onDeletePeriod={handleDeletePeriod}
          />
        </div>
      </header>

      {error && (
        <Card className="border-red-200">
          <CardContent className="py-4 text-sm text-red-600">
            {error}
          </CardContent>
        </Card>
      )}

      {loading ? (
        <div className="grid gap-4 md:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-32 rounded-xl" />
          ))}
        </div>
      ) : !snapshot ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-4 py-16">
            <p className="text-muted-foreground">
              Belum ada periode. Mulai dengan membuat bulan pertama.
            </p>
            <Button onClick={openNewPeriod}>Buat Periode Pertama</Button>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <Card>
              <CardContent className="space-y-1 py-5">
                <p className="text-sm text-muted-foreground">
                  Total Pemasukan (Kotor)
                </p>
                <p className="text-2xl font-bold tabular-nums text-emerald-600">
                  {formatIDR(totalGrossIncome)}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="space-y-1 py-5">
                <p className="text-sm text-muted-foreground">
                  Pemasukan Bersih
                </p>
                <p
                  className={`text-2xl font-bold tabular-nums ${
                    snapshot.totalNetIncome >= 0
                      ? "text-emerald-600"
                      : "text-red-600"
                  }`}
                >
                  {formatIDR(snapshot.totalNetIncome)}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="space-y-1 py-5">
                <p className="text-sm text-muted-foreground">Total Tabungan</p>
                <p className="text-2xl font-bold tabular-nums">
                  {formatIDR(tabunganTotal)}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="space-y-1 py-5">
                <p className="text-sm text-muted-foreground">
                  Total Pengeluaran
                </p>
                <p className="text-2xl font-bold tabular-nums">
                  {formatIDR(pengeluaranTotal)}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="space-y-1 py-5">
                <p className="text-sm text-muted-foreground">
                  Sisa (Belum Teralokasi)
                </p>
                <p
                  className={`text-2xl font-bold tabular-nums ${
                    unallocated >= 0 ? "text-blue-600" : "text-red-600"
                  }`}
                >
                  {formatIDR(unallocated)}
                </p>
              </CardContent>
            </Card>
          </div>

          <div
            className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-4 py-3 text-sm ${
              isBalanced
                ? "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300"
                : "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300"
            }`}
          >
            <div className="flex items-center gap-2 font-medium">
              <span>{isBalanced ? "✓ Balance (Sesuai)" : "⚠️ Tidak Seimbang"}</span>
              <span className="text-xs font-normal opacity-80">
                (Pemasukan = Potongan + Tabungan + Pengeluaran + Sisa)
              </span>
            </div>
            <div className="text-xs tabular-nums opacity-90">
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
                onEdit={editIncome}
                onDelete={deleteIncome}
              />
              <AllocationTable
                allocations={snapshot.allocations}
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
              />
              <LoanTracker
                loans={loans}
                onAddLoan={addLoan}
                onPayInstallment={payInstallment}
                onEditLoan={editLoan}
                onDeleteLoan={deleteLoan}
              />
            </div>
          </div>
        </>
      )}

      {newPeriodOpen && (
        <NewPeriodDialog
          onOpenChange={setNewPeriodOpen}
          previous={prefill ?? snapshot}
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
  );
}
