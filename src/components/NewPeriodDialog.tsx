"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type {
  DraftAllocation,
  DraftIncome,
  NewPeriodPayload,
  PeriodSnapshot,
} from "@/lib/types";

type Props = {
  onOpenChange: (open: boolean) => void;
  previous: PeriodSnapshot | null;
  onCreate: (payload: NewPeriodPayload) => Promise<void>;
};

function nextMonthYear(monthYear: string | undefined): string {
  if (!monthYear) return "";
  const [year, month] = monthYear.split("-").map(Number);
  const date = new Date(year, month, 1); // month is 1-based here -> next month
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

const newId = () => crypto.randomUUID();

/**
 * Mounted only while the dialog is open, so the draft is prefilled from
 * the previous month's snapshot at mount time — changing historical
 * settings never leaks forward.
 */
export function NewPeriodDialog({ onOpenChange, previous, onCreate }: Props) {
  const [monthYear, setMonthYear] = useState(() =>
    nextMonthYear(previous?.monthYear),
  );
  const [incomes, setIncomes] = useState<DraftIncome[]>(() =>
    previous?.incomes.map((item) => ({
      id: newId(),
      title: item.title,
      type: item.type,
      deductionType: item.type === "DEDUCTION" ? item.deductionType : "FIXED",
      value: String(
        item.type === "DEDUCTION" && item.deductionType === "PERCENTAGE"
          ? (item.percentageValue ?? 0)
          : item.amount,
      ),
      targetIncomeId: item.targetIncomeId ?? "ALL",
    })) ?? [],
  );
  const [allocations, setAllocations] = useState<DraftAllocation[]>(() =>
    previous?.allocations.map((allocation) => ({
      id: newId(),
      title: allocation.title,
      group: allocation.group,
      allocationType: allocation.allocationType,
      value: String(
        allocation.allocationType === "PERCENTAGE"
          ? (allocation.percentageValue ?? 0)
          : allocation.allocatedAmount,
      ),
    })) ?? [],
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (!monthYear) {
      setError("Pilih bulan terlebih dahulu");
      return;
    }
    setSubmitting(true);
    try {
      await onCreate({
        monthYear,
        incomes: incomes
          .filter((item) => item.title.trim())
          .map((item) => ({
            title: item.title.trim(),
            type: item.type,
            amount: Number(item.value) || 0,
            deductionType: item.deductionType,
            percentageValue:
              item.deductionType === "PERCENTAGE"
                ? Number(item.value) || 0
                : null,
            targetIncomeId:
              item.type === "DEDUCTION" && item.deductionType === "PERCENTAGE"
                ? item.targetIncomeId === "ALL"
                  ? null
                  : item.targetIncomeId
                : null,
          })),
        allocationSettings: allocations
          .filter((item) => item.title.trim())
          .map((item) => ({
            title: item.title.trim(),
            group: item.group,
            allocationType: item.allocationType,
            percentageValue:
              item.allocationType === "PERCENTAGE"
                ? Number(item.value) || 0
                : null,
            fixedValue:
              item.allocationType === "FIXED" ? Number(item.value) || 0 : null,
          })),
        // todos are NOT sent: the API seeds them from the active
        // "To-Do Awal Bulan" templates automatically.
      });
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal membuat periode");
    } finally {
      setSubmitting(false);
    }
  }

  const draftIncomeItems = incomes.filter((item) => item.type === "INCOME");

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] sm:max-w-2xl overflow-y-auto">
        {/* noValidate: step mismatches on prefilled derived percentages must
            not silently block submission — we validate manually instead. */}
        <form onSubmit={handleSubmit} noValidate>
          <DialogHeader>
            <DialogTitle>Buat Periode Baru</DialogTitle>
            <DialogDescription>
              Nilai awal disalin dari {previous ? `periode ${previous.monthYear}` : "template kosong"}.
              To-Do Awal Bulan otomatis dibuat dari daftar template yang sudah
              diatur. Semua perhitungan di-snapshot untuk bulan ini dan tidak
              mengubah data historis.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-6 py-4">
            <div className="space-y-2">
              <Label htmlFor="new-month">Bulan</Label>
              <Input
                id="new-month"
                type="month"
                value={monthYear}
                onChange={(event) => setMonthYear(event.target.value)}
                required
              />
            </div>

            {(
              [
                { type: "INCOME", label: "Pemasukan" },
                { type: "DEDUCTION", label: "Potongan" },
              ] as const
            ).map((section) => {
              const rows = incomes.filter((item) => item.type === section.type);
              return (
                <section key={section.type} className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label>{section.label}</Label>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        // new rows rise to the top of their section
                        setIncomes((prev) => [
                          {
                            id: newId(),
                            title: "",
                            type: section.type,
                            deductionType: "FIXED",
                            value: "0",
                            targetIncomeId: "ALL",
                          },
                          ...prev,
                        ])
                      }
                    >
                      <Plus /> Tambah
                    </Button>
                  </div>
                  {rows.map((item) => (
                    <div key={item.id} className="flex flex-col gap-2 rounded-md border p-2">
                      <div className="flex items-center gap-2">
                        <Input
                          placeholder="Judul"
                          value={item.title}
                          onChange={(event) =>
                            setIncomes((prev) =>
                              prev.map((row) =>
                                row.id === item.id
                                  ? { ...row, title: event.target.value }
                                  : row,
                              ),
                            )
                          }
                        />
                        {section.type === "DEDUCTION" && (
                          <Select
                            value={item.deductionType}
                            onValueChange={(value) =>
                              setIncomes((prev) =>
                                prev.map((row) =>
                                  row.id === item.id
                                    ? {
                                        ...row,
                                        deductionType:
                                          value as DraftIncome["deductionType"],
                                      }
                                    : row,
                                ),
                              )
                            }
                          >
                            <SelectTrigger className="w-32">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="PERCENTAGE">Persen (%)</SelectItem>
                              <SelectItem value="FIXED">Nominal</SelectItem>
                            </SelectContent>
                          </Select>
                        )}
                        <Input
                          type="number"
                          min={0}
                          step="any"
                          className="w-32"
                          value={item.value}
                          onChange={(event) =>
                            setIncomes((prev) =>
                              prev.map((row) =>
                                row.id === item.id
                                  ? { ...row, value: event.target.value }
                                  : row,
                              ),
                            )
                          }
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() =>
                            setIncomes((prev) =>
                              prev.filter((row) => row.id !== item.id),
                            )
                          }
                        >
                          <Trash2 className="size-4 text-muted-foreground" />
                        </Button>
                      </div>
                      {section.type === "DEDUCTION" && item.deductionType === "PERCENTAGE" && (
                        <div className="flex items-center gap-2 text-xs">
                          <span className="text-muted-foreground">Sumber Pemasukan:</span>
                          <Select
                            value={item.targetIncomeId ?? "ALL"}
                            onValueChange={(value) =>
                              setIncomes((prev) =>
                                prev.map((row) =>
                                  row.id === item.id
                                    ? { ...row, targetIncomeId: value }
                                    : row,
                                ),
                              )
                            }
                          >
                            <SelectTrigger className="h-8 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="ALL">
                                Semua Pemasukan (Total Basis A)
                              </SelectItem>
                              {draftIncomeItems.map((inc) => (
                                <SelectItem key={inc.id} value={inc.id}>
                                  {inc.title || "Pemasukan Tanpa Judul"}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      )}
                    </div>
                  ))}
                </section>
              );
            })}

            {(
              [
                { group: "TABUNGAN", label: "Alokasi Tabungan" },
                { group: "PENGELUARAN", label: "Alokasi Pengeluaran" },
              ] as const
            ).map((section) => {
              const rows = allocations.filter(
                (item) => item.group === section.group,
              );
              return (
                <section key={section.group} className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label>{section.label}</Label>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        // new rows rise to the top of their section
                        setAllocations((prev) => [
                          {
                            id: newId(),
                            title: "",
                            group: section.group,
                            allocationType: "PERCENTAGE",
                            value: "0",
                          },
                          ...prev,
                        ])
                      }
                    >
                      <Plus /> Tambah
                    </Button>
                  </div>
                  {rows.map((item) => (
                    <div key={item.id} className="flex items-center gap-2">
                      <Input
                        placeholder="Judul"
                        value={item.title}
                        onChange={(event) =>
                          setAllocations((prev) =>
                            prev.map((row) =>
                              row.id === item.id
                                ? { ...row, title: event.target.value }
                                : row,
                            ),
                          )
                        }
                      />
                      <Select
                        value={item.allocationType}
                        onValueChange={(value) =>
                          setAllocations((prev) =>
                            prev.map((row) =>
                              row.id === item.id
                                ? {
                                    ...row,
                                    allocationType:
                                      value as DraftAllocation["allocationType"],
                                  }
                                : row,
                            ),
                          )
                        }
                      >
                        <SelectTrigger className="w-32">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="PERCENTAGE">Persen (%)</SelectItem>
                          <SelectItem value="FIXED">Nominal</SelectItem>
                        </SelectContent>
                      </Select>
                      <Input
                        type="number"
                        min={0}
                        step="any"
                        className="w-32"
                        value={item.value}
                        onChange={(event) =>
                          setAllocations((prev) =>
                            prev.map((row) =>
                              row.id === item.id
                                ? { ...row, value: event.target.value }
                                : row,
                            ),
                          )
                        }
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() =>
                          setAllocations((prev) =>
                            prev.filter((row) => row.id !== item.id),
                          )
                        }
                      >
                        <Trash2 className="size-4 text-muted-foreground" />
                      </Button>
                    </div>
                  ))}
                </section>
              );
            })}

            {error && <p className="text-sm text-red-600">{error}</p>}
          </div>

          <DialogFooter>
            <Button type="submit" disabled={submitting}>
              {submitting ? "Menyimpan..." : "Buat Periode"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
