"use client";

import { useState } from "react";
import { Pencil, PiggyBank, ReceiptText, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatIDR } from "@/lib/calculation";
import type { PeriodSnapshot } from "@/lib/types";
import type { AllocationType, BudgetAllocation, GroupType } from "@prisma/client";

type EditPayload = {
  title: string;
  group: GroupType;
  allocationType: AllocationType;
  percentageValue?: number;
  fixedValue?: number;
};

type Props = {
  allocations: PeriodSnapshot["allocations"];
  onEdit: (id: string, payload: EditPayload) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
};

type EditForm = {
  title: string;
  group: GroupType;
  allocationType: AllocationType;
  value: string;
};



export function AllocationTable({ allocations, onEdit, onDelete }: Props) {
  const [editing, setEditing] = useState<BudgetAllocation | null>(null);
  const [form, setForm] = useState<EditForm>({
    title: "",
    group: "TABUNGAN",
    allocationType: "PERCENTAGE",
    value: "0",
  });
  const [submitting, setSubmitting] = useState(false);

  const tabungan = allocations.filter((a) => a.group === "TABUNGAN");
  const pengeluaran = allocations.filter((a) => a.group === "PENGELUARAN");

  const tabunganTotal = tabungan.reduce((sum, a) => sum + a.allocatedAmount, 0);
  const pengeluaranTotal = pengeluaran.reduce(
    (sum, a) => sum + a.allocatedAmount,
    0,
  );

  function openEdit(allocation: BudgetAllocation) {
    setEditing(allocation);
    setForm({
      title: allocation.title,
      group: allocation.group,
      allocationType: allocation.allocationType,
      value: String(
        allocation.allocationType === "PERCENTAGE"
          ? (allocation.percentageValue ?? 0)
          : allocation.allocatedAmount,
      ),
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
        group: form.group,
        allocationType: form.allocationType,
        percentageValue:
          form.allocationType === "PERCENTAGE" ? Number(form.value) || 0 : undefined,
        fixedValue:
          form.allocationType === "FIXED" ? Number(form.value) || 0 : undefined,
      });
      setEditing(null);
    } catch (err) {
      window.alert(err instanceof Error ? err.message : "Gagal menyimpan");
    } finally {
      setSubmitting(false);
    }
  }

  function handleDelete(allocation: BudgetAllocation) {
    if (window.confirm(`Hapus "${allocation.title}" dari periode ini?`)) {
      void onDelete(allocation.id).catch((err: unknown) =>
        window.alert(err instanceof Error ? err.message : "Gagal menghapus"),
      );
    }
  }

  function renderRows(rows: PeriodSnapshot["allocations"]) {
    return rows.map((allocation) => (
      <TableRow key={allocation.id} className="group">
        <TableCell>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{allocation.title}</span>
            {allocation.allocationType === "PERCENTAGE" ? (
              <Badge variant="secondary" className="px-1.5 py-0 text-[11px] font-semibold text-blue-700 bg-blue-100">
                {allocation.percentageValue}%
              </Badge>
            ) : (
              <Badge variant="outline" className="px-1.5 py-0 text-[11px] font-semibold text-slate-600 border-slate-300">
                $
              </Badge>
            )}
          </div>
        </TableCell>
        <TableCell className="text-right tabular-nums font-semibold">
          {formatIDR(allocation.allocatedAmount)}
        </TableCell>
        <TableCell className="w-20 text-right">
          <div className="flex justify-end gap-1 opacity-0 transition-opacity group-hover:opacity-100">
            <Button
              variant="ghost"
              size="icon"
              className="size-7"
              aria-label="Edit"
              onClick={() => openEdit(allocation)}
            >
              <Pencil className="size-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="size-7"
              aria-label="Hapus"
              onClick={() => handleDelete(allocation)}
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
        <CardTitle className="text-base">Alokasi Dana</CardTitle>
        <div className="text-right text-xs text-muted-foreground">
          <p>
            Tabungan:{" "}
            <span className="font-semibold text-foreground tabular-nums">
              {formatIDR(tabunganTotal)}
            </span>
          </p>
          <p>
            Pengeluaran:{" "}
            <span className="font-semibold text-foreground tabular-nums">
              {formatIDR(pengeluaranTotal)}
            </span>
          </p>
        </div>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="TABUNGAN">
          <TabsList className="mb-4">
            <TabsTrigger value="TABUNGAN">
              <PiggyBank className="size-4" /> Tabungan
            </TabsTrigger>
            <TabsTrigger value="PENGELUARAN">
              <ReceiptText className="size-4" /> Pengeluaran
            </TabsTrigger>
          </TabsList>
          {(["TABUNGAN", "PENGELUARAN"] as const).map((group) => {
            const rows = group === "TABUNGAN" ? tabungan : pengeluaran;
            return (
              <TabsContent key={group} value={group}>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Item</TableHead>
                      <TableHead className="text-right">Nominal</TableHead>
                      <TableHead className="w-20" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {renderRows(rows)}
                    {rows.length === 0 && (
                      <TableRow>
                        <TableCell
                          colSpan={3}
                          className="text-center text-sm text-slate-400"
                        >
                          Belum ada alokasi
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </TabsContent>
            );
          })}
        </Tabs>
      </CardContent>

      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="sm:max-w-lg">
          <form onSubmit={handleSave} noValidate>
            <DialogHeader>
              <DialogTitle>Edit Alokasi</DialogTitle>
              <DialogDescription>
                Perubahan hanya berlaku untuk snapshot periode ini. Untuk tipe
                persen, nominal dihitung ulang dari pemasukan bersih.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="allocation-edit-title">Judul</Label>
                <Input
                  id="allocation-edit-title"
                  value={form.title}
                  onChange={(event) => setForm({ ...form, title: event.target.value })}
                  required
                />
              </div>
              <div className="grid grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="allocation-edit-group">Grup</Label>
                  <Select
                    value={form.group}
                    onValueChange={(value) =>
                      setForm({ ...form, group: value as GroupType })
                    }
                  >
                    <SelectTrigger id="allocation-edit-group">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="TABUNGAN">Tabungan</SelectItem>
                      <SelectItem value="PENGELUARAN">Pengeluaran</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="allocation-edit-type">Tipe</Label>
                  <Select
                    value={form.allocationType}
                    onValueChange={(value) =>
                      setForm({ ...form, allocationType: value as AllocationType })
                    }
                  >
                    <SelectTrigger id="allocation-edit-type">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="PERCENTAGE">Persen (%)</SelectItem>
                      <SelectItem value="FIXED">Nominal</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="allocation-edit-value">
                    {form.allocationType === "PERCENTAGE" ? "Persen" : "Nominal"}
                  </Label>
                  <Input
                    id="allocation-edit-value"
                    type="number"
                    min={0}
                    step="any"
                    value={form.value}
                    onChange={(event) => setForm({ ...form, value: event.target.value })}
                  />
                </div>
              </div>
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
