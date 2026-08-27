"use client";

import { useState } from "react";
import { ArrowDownCircle, ArrowUpCircle, Pencil, Plus, Trash2, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatIDR, formatThousands, parseThousands } from "@/lib/calculation";
import { Badge } from "@/components/ui/badge";
import type { AllocationType, IncomeItem, IncomeType } from "@/lib/types";

type Props = {
  incomes: IncomeItem[];
  totalNetIncome: number;
  onAdd?: (payload: {
    title: string;
    amount: number;
    type: IncomeType;
    deductionType?: AllocationType;
    percentageValue?: number;
    targetIncomeId?: string | null;
  }) => Promise<void>;
  onEdit: (
    id: string,
    payload: {
      title: string;
      amount: number;
      type: IncomeType;
      deductionType?: AllocationType;
      percentageValue?: number;
      targetIncomeId?: string | null;
    },
  ) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
};

type EditForm = {
  title: string;
  type: IncomeType;
  deductionType: AllocationType;
  value: string;
  targetIncomeId: string;
};

export function IncomeSection({ incomes, totalNetIncome, onAdd, onEdit, onDelete }: Props) {
  const [editing, setEditing] = useState<IncomeItem | null>(null);
  const [form, setForm] = useState<EditForm>({
    title: "",
    type: "INCOME",
    deductionType: "FIXED",
    value: "0",
    targetIncomeId: "ALL",
  });
  const [submitting, setSubmitting] = useState(false);

  const incomeItems = incomes.filter((item) => item.type === "INCOME");
  const deductionItems = incomes.filter((item) => item.type === "DEDUCTION");

  function openEdit(item: IncomeItem) {
    setEditing(item);
    setForm({
      title: item.title,
      type: item.type,
      deductionType: item.type === "DEDUCTION" ? item.deductionType : "FIXED",
      value: String(
        item.type === "DEDUCTION" && item.deductionType === "PERCENTAGE"
          ? (item.percentageValue ?? 0)
          : item.amount,
      ),
      targetIncomeId: item.targetIncomeId ?? "ALL",
    });
  }

  async function handleSave(event: React.FormEvent) {
    event.preventDefault();
    if (!editing) return;
    if (!form.title.trim()) {
      window.alert("Judul wajib diisi");
      return;
    }
    setSubmitting(true);
    try {
      await onEdit(editing.id, {
        title: form.title.trim(),
        type: form.type,
        amount: Number(form.value) || 0,
        deductionType: form.deductionType,
        percentageValue:
          form.deductionType === "PERCENTAGE" ? Number(form.value) || 0 : undefined,
        targetIncomeId:
          form.type === "DEDUCTION"
            ? form.targetIncomeId === "ALL" || !form.targetIncomeId
              ? null
              : form.targetIncomeId
            : null,
      });
      setEditing(null);
    } catch (err) {
      window.alert(err instanceof Error ? err.message : "Gagal menyimpan");
    } finally {
      setSubmitting(false);
    }
  }

  function handleDelete(item: IncomeItem) {
    if (window.confirm(`Hapus "${item.title}" dari periode ini?`)) {
      void onDelete(item.id).catch((err: unknown) =>
        window.alert(err instanceof Error ? err.message : "Gagal menghapus"),
      );
    }
  }

  function renderRows(items: IncomeItem[]) {
    return items.map((item) => (
      <TableRow key={item.id} className="group">
        <TableCell>
          {item.type === "INCOME" ? (
            <ArrowDownCircle className="size-4 text-emerald-500" />
          ) : (
            <ArrowUpCircle className="size-4 text-red-500" />
          )}
        </TableCell>
        <TableCell>
          <div className="flex items-center gap-2">
            <span>{item.title}</span>
            {item.type === "DEDUCTION" && item.targetIncomeId && (() => {
              const target = incomes.find((i) => i.id === item.targetIncomeId);
              return target ? (
                <span className="inline-flex items-center rounded-md bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                  {target.title}
                </span>
              ) : null;
            })()}
          </div>
        </TableCell>
        <TableCell className="text-right tabular-nums">
          {formatIDR(item.amount)}
        </TableCell>
        <TableCell className="w-20 text-right">
          <div className="flex justify-end gap-1 opacity-0 transition-opacity group-hover:opacity-100">
            <Button
              variant="ghost"
              size="icon"
              className="size-7"
              aria-label="Edit"
              onClick={() => openEdit(item)}
            >
              <Pencil className="size-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="size-7"
              aria-label="Hapus"
              onClick={() => handleDelete(item)}
            >
              <Trash2 className="size-3.5 text-red-500" />
            </Button>
          </div>
        </TableCell>
      </TableRow>
    ));
  }

  const [addOpen, setAddOpen] = useState(false);
  const [addForm, setAddForm] = useState({
    title: "",
    type: "INCOME" as IncomeType,
    deductionType: "FIXED" as AllocationType,
    value: "",
    targetIncomeId: "ALL",
  });

  async function handleAddSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!addForm.title.trim() || !onAdd) return;
    const parsedVal = Number(addForm.value) || 0;
    setSubmitting(true);
    try {
      if (addForm.type === "INCOME") {
        await onAdd({
          title: addForm.title.trim(),
          type: "INCOME",
          amount: parsedVal,
        });
      } else {
        await onAdd({
          title: addForm.title.trim(),
          type: "DEDUCTION",
          amount: addForm.deductionType === "FIXED" ? parsedVal : 0,
          deductionType: addForm.deductionType,
          percentageValue: addForm.deductionType === "PERCENTAGE" ? parsedVal : 0,
          targetIncomeId: addForm.targetIncomeId,
        });
      }
      setAddOpen(false);
      setAddForm({
        title: "",
        type: "INCOME",
        deductionType: "FIXED",
        value: "",
        targetIncomeId: "ALL",
      });
    } catch (err) {
      window.alert(err instanceof Error ? err.message : "Gagal menambah item");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <div className="flex items-center gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Wallet className="size-4" /> Pemasukan &amp; Potongan
            </CardTitle>
            <p className="mt-0.5 text-[11px] text-slate-400">Dari mana uang masuk — dan apa yang langsung dipotong.</p>
          </div>
          {onAdd && (
            <Button
              variant="outline"
              size="sm"
              className="h-8 rounded-xl gap-1 text-xs"
              onClick={() => setAddOpen(true)}
            >
              <Plus className="size-3.5" /> Tambah
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-8" />
              <TableHead>Pemasukan</TableHead>
              <TableHead className="text-right">Nominal</TableHead>
              <TableHead className="w-20" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {renderRows(incomeItems)}
            {incomeItems.length === 0 && (
              <TableRow>
                <TableCell colSpan={4} className="text-center text-muted-foreground">
                  Belum ada item pemasukan
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-8" />
              <TableHead>Potongan</TableHead>
              <TableHead className="text-right">Nominal</TableHead>
              <TableHead className="w-20" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {deductionItems.map((item) => {
              const targetItem = incomeItems.find((inc) => inc.id === item.targetIncomeId);
              return (
                <TableRow key={item.id} className="group">
                  <TableCell>
                    <ArrowUpCircle className="size-4 text-red-500" />
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{item.title}</span>
                      {item.deductionType === "PERCENTAGE" ? (
                        <div className="flex items-center gap-1">
                          <Badge variant="secondary" className="px-1.5 py-0 text-[11px] font-semibold text-violet-700 bg-violet-100">
                            {item.percentageValue}%
                          </Badge>
                          <Badge variant="outline" className="text-[10px] text-slate-500 border-slate-200">
                            {targetItem ? targetItem.title : "Semua Pemasukan"}
                          </Badge>
                        </div>
                      ) : (
                        <Badge variant="outline" className="px-1.5 py-0 text-[11px] font-semibold text-slate-600 border-slate-300">
                          $
                        </Badge>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-right tabular-nums font-semibold">
                    {formatIDR(item.amount)}
                  </TableCell>
                  <TableCell className="w-20 text-right">
                    <div className="flex justify-end gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-7"
                        aria-label="Edit"
                        onClick={() => openEdit(item)}
                      >
                        <Pencil className="size-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-7"
                        aria-label="Hapus"
                        onClick={() => handleDelete(item)}
                      >
                        <Trash2 className="size-3.5 text-red-500" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
            {deductionItems.length === 0 && (
              <TableRow>
                <TableCell colSpan={4} className="text-center text-sm text-slate-400">
                  Belum ada item potongan
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </CardContent>

      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="sm:max-w-md">
          <form onSubmit={handleSave} noValidate>
            <DialogHeader>
              <DialogTitle>Edit Item</DialogTitle>
              <DialogDescription>
                Perubahan hanya berlaku untuk periode ini (snapshot bulan ini).
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="income-edit-title">Judul</Label>
                <Input
                  id="income-edit-title"
                  value={form.title}
                  onChange={(event) => setForm({ ...form, title: event.target.value })}
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="income-edit-type">Jenis</Label>
                  <Select
                    value={form.type}
                    onValueChange={(value) =>
                      setForm({ ...form, type: value as IncomeType })
                    }
                  >
                    <SelectTrigger id="income-edit-type">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="INCOME">Pemasukan</SelectItem>
                      <SelectItem value="DEDUCTION">Potongan</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="income-edit-value">
                    {form.type === "DEDUCTION" && form.deductionType === "PERCENTAGE"
                      ? "Persen (%)"
                      : "Nominal"}
                  </Label>
                  <Input
                    id="income-edit-value"
                    type={form.type === "DEDUCTION" && form.deductionType === "PERCENTAGE" ? "number" : "text"}
                    inputMode={form.type === "DEDUCTION" && form.deductionType === "PERCENTAGE" ? "decimal" : "numeric"}
                    min={0}
                    step="any"
                    value={form.type === "DEDUCTION" && form.deductionType === "PERCENTAGE" ? form.value : formatThousands(form.value)}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        value: form.type === "DEDUCTION" && form.deductionType === "PERCENTAGE"
                          ? event.target.value
                          : parseThousands(event.target.value),
                      })
                    }
                  />
                </div>
              </div>
              {form.type === "DEDUCTION" && (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="income-edit-deduction-type">Cara Potong</Label>
                    <Select
                      value={form.deductionType}
                      onValueChange={(value) =>
                        setForm({ ...form, deductionType: value as AllocationType })
                      }
                    >
                      <SelectTrigger id="income-edit-deduction-type">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="PERCENTAGE">Persen (%)</SelectItem>
                        <SelectItem value="FIXED">Nominal tetap</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="income-edit-target">Sumber Pemasukan Target</Label>
                    <Select
                      value={form.targetIncomeId}
                      onValueChange={(value) =>
                        setForm({ ...form, targetIncomeId: value })
                      }
                    >
                      <SelectTrigger id="income-edit-target">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ALL">
                          Semua Pemasukan (Total Basis A)
                        </SelectItem>
                        {incomeItems.map((inc) => (
                          <SelectItem key={inc.id} value={inc.id}>
                            {inc.title} ({formatIDR(inc.amount)})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </>
              )}
            </div>
            <DialogFooter>
              <Button type="submit" disabled={submitting}>
                Simpan
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      {/* Modal Add Item */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="sm:max-w-md rounded-3xl border border-slate-200/80 bg-white/95 p-0 shadow-2xl backdrop-blur-xl overflow-hidden">
          <form id="add-income-form" onSubmit={handleAddSubmit} noValidate className="flex flex-col flex-1">
            <DialogHeader className="p-6 pb-2 border-b border-slate-100">
              <DialogTitle className="text-xl font-bold text-slate-900">Tambah Pemasukan / Potongan</DialogTitle>
              <DialogDescription className="text-xs text-slate-500">
                Item baru akan otomatis dikalkulasi ke dalam periode bulan ini.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 p-6 py-4">
              <div className="space-y-2">
                <Label>Kategori Item</Label>
                <Select
                  value={addForm.type}
                  onValueChange={(val) =>
                    setAddForm({ ...addForm, type: val as IncomeType })
                  }
                >
                  <SelectTrigger className="rounded-xl border-slate-300">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-2xl">
                    <SelectItem value="INCOME">Pemasukan</SelectItem>
                    <SelectItem value="DEDUCTION">Potongan</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="income-add-title">Judul Item</Label>
                <Input
                  id="income-add-title"
                  placeholder="e.g. Gaji Pokok, Bonus, Zakat"
                  className="rounded-xl border-slate-300"
                  value={addForm.title}
                  onChange={(e) =>
                    setAddForm({ ...addForm, title: e.target.value })
                  }
                />
              </div>

              {addForm.type === "DEDUCTION" && (
                <div className="space-y-2">
                  <Label>Tipe Potongan</Label>
                  <Select
                    value={addForm.deductionType}
                    onValueChange={(val) =>
                      setAddForm({ ...addForm, deductionType: val as AllocationType })
                    }
                  >
                    <SelectTrigger className="rounded-xl border-slate-300">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-2xl">
                      <SelectItem value="PERCENTAGE">Persen (%)</SelectItem>
                      <SelectItem value="FIXED">Nominal Tetap ($)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="income-add-value">
                  {addForm.type === "DEDUCTION" && addForm.deductionType === "PERCENTAGE"
                    ? "Persentase (%)"
                    : "Nominal (Rp)"}
                </Label>
                <Input
                  id="income-add-value"
                  type={addForm.type === "DEDUCTION" && addForm.deductionType === "PERCENTAGE" ? "number" : "text"}
                  inputMode={addForm.type === "DEDUCTION" && addForm.deductionType === "PERCENTAGE" ? "decimal" : "numeric"}
                  min={0}
                  step="any"
                  placeholder={addForm.type === "DEDUCTION" && addForm.deductionType === "PERCENTAGE" ? "2.5" : "5.000.000"}
                  className="rounded-xl border-slate-300"
                  value={addForm.type === "DEDUCTION" && addForm.deductionType === "PERCENTAGE" ? addForm.value : formatThousands(addForm.value)}
                  onChange={(e) =>
                    setAddForm({
                      ...addForm,
                      value: addForm.type === "DEDUCTION" && addForm.deductionType === "PERCENTAGE"
                        ? e.target.value
                        : parseThousands(e.target.value),
                    })
                  }
                />
              </div>

              {addForm.type === "DEDUCTION" && (
                <div className="space-y-2">
                  <Label>Sumber Pemasukan Target</Label>
                  <Select
                    value={addForm.targetIncomeId}
                    onValueChange={(val) =>
                      setAddForm({ ...addForm, targetIncomeId: val })
                    }
                  >
                    <SelectTrigger className="rounded-xl border-slate-300">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-2xl">
                      <SelectItem value="ALL">Semua Pemasukan (Basis A)</SelectItem>
                      {incomeItems.map((inc) => (
                        <SelectItem key={inc.id} value={inc.id}>
                          {inc.title} ({formatIDR(inc.amount)})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
          </form>
          <DialogFooter className="p-5 px-6 pb-6 border-t border-slate-100/80 bg-slate-50/90 rounded-b-3xl">
            <Button type="submit" form="add-income-form" className="rounded-xl px-6 py-2.5 font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs" disabled={submitting}>
              Tambah Item
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
