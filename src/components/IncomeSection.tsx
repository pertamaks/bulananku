"use client";

import { useState } from "react";
import { ArrowDownCircle, ArrowUpCircle, Pencil, Trash2, Wallet } from "lucide-react";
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
import { formatIDR } from "@/lib/calculation";
import { Badge } from "@/components/ui/badge";
import type { AllocationType, IncomeItem, IncomeType } from "@prisma/client";

type Props = {
  incomes: IncomeItem[];
  totalNetIncome: number;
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

export function IncomeSection({ incomes, totalNetIncome, onEdit, onDelete }: Props) {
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
          form.type === "DEDUCTION" && form.deductionType === "PERCENTAGE"
            ? form.targetIncomeId === "ALL"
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
            <ArrowUpCircle className="size-4 text-emerald-500" />
          ) : (
            <ArrowDownCircle className="size-4 text-red-500" />
          )}
        </TableCell>
        <TableCell>{item.title}</TableCell>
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

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle className="flex items-center gap-2 text-base">
          <Wallet className="size-4" /> Pemasukan &amp; Potongan
        </CardTitle>
        <div className="text-right">
          <p className="text-xs text-muted-foreground">Pemasukan Bersih</p>
          <p
            className={`font-semibold tabular-nums ${
              totalNetIncome >= 0 ? "text-emerald-600" : "text-red-600"
            }`}
          >
            {formatIDR(totalNetIncome)}
          </p>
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
                    <ArrowDownCircle className="size-4 text-red-500" />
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
                    type="number"
                    min={0}
                    step="any"
                    value={form.value}
                    onChange={(event) => setForm({ ...form, value: event.target.value })}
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
                  {form.deductionType === "PERCENTAGE" && (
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
                  )}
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
    </Card>
  );
}
