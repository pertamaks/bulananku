"use client";

import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, HandCoins, Pencil, Plus, Trash2 } from "lucide-react";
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
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { calculateLoanRemaining, formatIDR } from "@/lib/calculation";
import type { InternalLoan } from "@prisma/client";

type AddPayload = {
  sourceName: string;
  itemName: string;
  totalAmount: number;
  termMonths: number;
  monthlyInstallment: number;
};

type EditPayload = AddPayload & { paidMonths: number };

type Props = {
  loans: InternalLoan[];
  onAddLoan: (payload: AddPayload) => Promise<void>;
  onPayInstallment: (id: string) => Promise<void>;
  onEditLoan: (id: string, payload: EditPayload) => Promise<void>;
  onDeleteLoan: (id: string) => Promise<void>;
};

const EMPTY_FORM = {
  sourceName: "",
  itemName: "",
  totalAmount: "",
  termMonths: "",
  monthlyInstallment: "",
};

type EditForm = {
  sourceName: string;
  itemName: string;
  totalAmount: string;
  termMonths: string;
  monthlyInstallment: string;
  paidMonths: string;
};

export function LoanTracker({
  loans,
  onAddLoan,
  onPayInstallment,
  onEditLoan,
  onDeleteLoan,
}: Props) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [editing, setEditing] = useState<InternalLoan | null>(null);
  const [editForm, setEditForm] = useState<EditForm>({
    sourceName: "",
    itemName: "",
    totalAmount: "0",
    termMonths: "0",
    monthlyInstallment: "0",
    paidMonths: "0",
  });
  const [showLunas, setShowLunas] = useState(false);

  // Suggestions for the source input, from previously used bucket names.
  const sourceSuggestions = useMemo(
    () => [...new Set(loans.map((loan) => loan.sourceName).filter(Boolean))].sort(),
    [loans],
  );

  const unpaid = loans.filter((loan) => loan.status === "BELUM_LUNAS");
  const lunas = loans.filter((loan) => loan.status === "LUNAS");
  const visibleLunas = showLunas ? lunas : lunas.slice(0, 3);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!form.sourceName.trim() || !form.itemName.trim()) {
      window.alert("Sumber tabungan dan nama item wajib diisi");
      return;
    }
    setSubmitting(true);
    try {
      await onAddLoan({
        sourceName: form.sourceName.trim(),
        itemName: form.itemName.trim(),
        totalAmount: Number(form.totalAmount),
        termMonths: Number(form.termMonths || 0),
        monthlyInstallment: Number(form.monthlyInstallment || 0),
      });
      setForm(EMPTY_FORM);
      setOpen(false);
    } catch (err) {
      window.alert(err instanceof Error ? err.message : "Gagal menyimpan");
    } finally {
      setSubmitting(false);
    }
  }

  function openEdit(loan: InternalLoan) {
    setEditing(loan);
    setEditForm({
      sourceName: loan.sourceName,
      itemName: loan.itemName,
      totalAmount: String(loan.totalAmount),
      termMonths: String(loan.termMonths),
      monthlyInstallment: String(loan.monthlyInstallment),
      paidMonths: String(loan.paidMonths),
    });
  }

  async function handleEditSave(event: React.FormEvent) {
    event.preventDefault();
    if (!editing) return;
    if (!editForm.itemName.trim()) {
      window.alert("Nama item wajib diisi");
      return;
    }
    setSubmitting(true);
    try {
      await onEditLoan(editing.id, {
        sourceName: editForm.sourceName.trim(),
        itemName: editForm.itemName.trim(),
        totalAmount: Number(editForm.totalAmount),
        termMonths: Number(editForm.termMonths || 0),
        monthlyInstallment: Number(editForm.monthlyInstallment || 0),
        paidMonths: Number(editForm.paidMonths || 0),
      });
      setEditing(null);
    } catch (err) {
      window.alert(err instanceof Error ? err.message : "Gagal menyimpan");
    } finally {
      setSubmitting(false);
    }
  }

  function handleDelete(loan: InternalLoan) {
    if (window.confirm(`Hapus kasbon "${loan.itemName}"?`)) {
      void onDeleteLoan(loan.id).catch((err: unknown) =>
        window.alert(err instanceof Error ? err.message : "Gagal menghapus"),
      );
    }
  }

  function renderLoan(loan: InternalLoan) {
    const remaining = calculateLoanRemaining(loan);
    const progress =
      loan.termMonths > 0
        ? Math.min(100, (loan.paidMonths / loan.termMonths) * 100)
        : 0;
    return (
      <div key={loan.id} className="rounded-lg border p-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="font-medium">{loan.itemName}</p>
            <p className="text-xs text-muted-foreground">
              dari {loan.sourceName} · {formatIDR(loan.totalAmount)}
            </p>
          </div>
          <div className="flex items-center gap-1">
            <Badge
              variant={loan.status === "LUNAS" ? "default" : "secondary"}
            >
              {loan.status === "LUNAS" ? "Lunas" : "Belum Lunas"}
            </Badge>
            <Button
              variant="ghost"
              size="icon"
              className="size-7"
              aria-label="Edit"
              onClick={() => openEdit(loan)}
            >
              <Pencil className="size-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="size-7"
              aria-label="Hapus"
              onClick={() => handleDelete(loan)}
            >
              <Trash2 className="size-3.5 text-red-500" />
            </Button>
          </div>
        </div>
        {loan.termMonths > 0 && (
          <>
            <Progress value={progress} className="mt-3" />
            <div className="mt-2 flex items-center justify-between gap-2">
              <p className="text-xs text-muted-foreground tabular-nums">
                {loan.paidMonths}/{loan.termMonths} bulan · sisa{" "}
                {formatIDR(remaining)}
              </p>
              {loan.status === "BELUM_LUNAS" && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onPayInstallment(loan.id)}
                >
                  Bayar 1x
                </Button>
              )}
            </div>
          </>
        )}
        {loan.termMonths === 0 && loan.status === "BELUM_LUNAS" && (
          <p className="mt-2 text-xs text-muted-foreground tabular-nums">
            sisa {formatIDR(remaining)}
          </p>
        )}
      </div>
    );
  }

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle className="flex items-center gap-2 text-base">
          <HandCoins className="size-4" /> Kasbon Tabungan
        </CardTitle>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button variant="outline" size="sm">
              <Plus /> Kasbon Baru
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-md rounded-3xl border border-slate-200/80 bg-white/95 p-0 shadow-2xl backdrop-blur-xl overflow-hidden">
            <form id="add-loan-form" onSubmit={handleSubmit} noValidate className="flex flex-col flex-1">
              <DialogHeader className="p-6 pb-2 border-b border-slate-100">
                <DialogTitle className="text-xl font-bold text-slate-900">Tambah Kasbon</DialogTitle>
                <DialogDescription className="text-xs text-slate-500">
                  Kasbon berdiri sendiri — tidak terikat periode bulanan.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 p-6 py-4">
                <div className="space-y-2">
                  <Label htmlFor="loan-source">Sumber Tabungan (Wadah Kasbon)</Label>
                  {sourceSuggestions.length > 0 ? (
                    <div className="space-y-2">
                      <Select
                        value={sourceSuggestions.includes(form.sourceName) ? form.sourceName : (form.sourceName ? "CUSTOM" : "")}
                        onValueChange={(val) => {
                          if (val === "CUSTOM") {
                            setForm({ ...form, sourceName: "" });
                          } else {
                            setForm({ ...form, sourceName: val });
                          }
                        }}
                      >
                        <SelectTrigger className="w-full rounded-xl border-slate-300">
                          <SelectValue placeholder="Pilih wadah tabungan..." />
                        </SelectTrigger>
                        <SelectContent className="rounded-2xl">
                          {sourceSuggestions.map((source) => (
                            <SelectItem key={source} value={source}>
                              {source}
                            </SelectItem>
                          ))}
                          <SelectItem value="CUSTOM">+ Sumber / Wadah Baru...</SelectItem>
                        </SelectContent>
                      </Select>
                      {(!sourceSuggestions.includes(form.sourceName) || form.sourceName === "") && (
                        <Input
                          id="loan-source"
                          placeholder="Ketik sumber tabungan baru (e.g., Tabungan Rumah)"
                          className="rounded-xl border-slate-300"
                          value={form.sourceName}
                          onChange={(event) =>
                            setForm({ ...form, sourceName: event.target.value })
                          }
                        />
                      )}
                    </div>
                  ) : (
                    <Input
                      id="loan-source"
                      placeholder="e.g., Tabungan Rumah"
                      className="rounded-xl border-slate-300"
                      value={form.sourceName}
                      onChange={(event) =>
                        setForm({ ...form, sourceName: event.target.value })
                      }
                    />
                  )}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="loan-item">Nama Item</Label>
                  <Input
                    id="loan-item"
                    placeholder="e.g., iPhone, Skuter"
                    className="rounded-xl border-slate-300"
                    value={form.itemName}
                    onChange={(event) =>
                      setForm({ ...form, itemName: event.target.value })
                    }
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="loan-total">Total Pinjaman</Label>
                    <Input
                      id="loan-total"
                      type="number"
                      min={0}
                      step="any"
                      placeholder="5000000"
                      className="rounded-xl border-slate-300"
                      value={form.totalAmount}
                      onChange={(event) =>
                        setForm({ ...form, totalAmount: event.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="loan-term">Tenor (bulan)</Label>
                    <Input
                      id="loan-term"
                      type="number"
                      min={0}
                      placeholder="12"
                      className="rounded-xl border-slate-300"
                      value={form.termMonths}
                      onChange={(event) =>
                        setForm({ ...form, termMonths: event.target.value })
                      }
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="loan-installment">Cicilan per Bulan</Label>
                  <Input
                    id="loan-installment"
                    type="number"
                    min={0}
                    step="any"
                    placeholder="420000"
                    className="rounded-xl border-slate-300"
                    value={form.monthlyInstallment}
                    onChange={(event) =>
                      setForm({ ...form, monthlyInstallment: event.target.value })
                    }
                  />
                </div>
              </div>
            </form>
            <DialogFooter className="p-5 px-6 pb-6 border-t border-slate-100/80 bg-slate-50/90 rounded-b-3xl">
              <Button type="submit" form="add-loan-form" className="rounded-xl px-6 py-2.5 font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs" disabled={submitting}>
                Simpan Kasbon
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent className="space-y-4">
        {unpaid.length === 0 && (
          <p className="text-center text-sm text-muted-foreground">
            Tidak ada kasbon berjalan 🎉
          </p>
        )}
        {unpaid.map(renderLoan)}

        {lunas.length > 0 && (
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => setShowLunas(!showLunas)}
              className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
            >
              {showLunas ? (
                <ChevronDown className="size-3.5" />
              ) : (
                <ChevronRight className="size-3.5" />
              )}
              Riwayat lunas ({lunas.length})
            </button>
            {showLunas && lunas.map(renderLoan)}
            {!showLunas &&
              visibleLunas.map((loan) => (
                <div key={`recent-${loan.id}`} className="opacity-70">
                  {renderLoan(loan)}
                </div>
              ))}
          </div>
        )}
        {loans.length === 0 && (
          <p className="text-center text-sm text-muted-foreground">
            Belum ada kasbon
          </p>
        )}
      </CardContent>

      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="sm:max-w-md rounded-3xl border border-slate-200/80 bg-white/95 p-0 shadow-2xl backdrop-blur-xl overflow-hidden">
          <form id="edit-loan-form" onSubmit={handleEditSave} noValidate className="flex flex-col flex-1">
            <DialogHeader className="p-6 pb-2 border-b border-slate-100">
              <DialogTitle className="text-xl font-bold text-slate-900">Edit Kasbon</DialogTitle>
              <DialogDescription className="text-xs text-slate-500">
                Status lunas dihitung ulang otomatis dari tenor dan bulan terbayar.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 p-6 py-4">
              <div className="space-y-2">
                <Label htmlFor="loan-edit-source">Sumber Tabungan</Label>
                <Input
                  id="loan-edit-source"
                  list="loan-edit-sources"
                  className="rounded-xl border-slate-300"
                  value={editForm.sourceName}
                  onChange={(event) =>
                    setEditForm({ ...editForm, sourceName: event.target.value })
                  }
                />
                <datalist id="loan-edit-sources">
                  {sourceSuggestions.map((source) => (
                    <option key={source} value={source} />
                  ))}
                </datalist>
              </div>
              <div className="space-y-2">
                <Label htmlFor="loan-edit-item">Nama Item</Label>
                <Input
                  id="loan-edit-item"
                  className="rounded-xl border-slate-300"
                  value={editForm.itemName}
                  onChange={(event) =>
                    setEditForm({ ...editForm, itemName: event.target.value })
                  }
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="loan-edit-total">Total Pinjaman</Label>
                  <Input
                    id="loan-edit-total"
                    type="number"
                    min={0}
                    step="any"
                    className="rounded-xl border-slate-300"
                    value={editForm.totalAmount}
                    onChange={(event) =>
                      setEditForm({ ...editForm, totalAmount: event.target.value })
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="loan-edit-term">Tenor (bulan)</Label>
                  <Input
                    id="loan-edit-term"
                    type="number"
                    min={0}
                    className="rounded-xl border-slate-300"
                    value={editForm.termMonths}
                    onChange={(event) =>
                      setEditForm({ ...editForm, termMonths: event.target.value })
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="loan-edit-installment">Cicilan per Bulan</Label>
                  <Input
                    id="loan-edit-installment"
                    type="number"
                    min={0}
                    step="any"
                    className="rounded-xl border-slate-300"
                    value={editForm.monthlyInstallment}
                    onChange={(event) =>
                      setEditForm({ ...editForm, monthlyInstallment: event.target.value })
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="loan-edit-paid">Bulan Terbayar</Label>
                  <Input
                    id="loan-edit-paid"
                    type="number"
                    min={0}
                    className="rounded-xl border-slate-300"
                    value={editForm.paidMonths}
                    onChange={(event) =>
                      setEditForm({ ...editForm, paidMonths: event.target.value })
                    }
                  />
                </div>
              </div>
            </div>
          </form>
          <DialogFooter className="p-5 px-6 pb-6 border-t border-slate-100/80 bg-slate-50/90 rounded-b-3xl">
            <Button type="submit" form="edit-loan-form" className="rounded-xl px-6 py-2.5 font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs" disabled={submitting}>
              Simpan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
