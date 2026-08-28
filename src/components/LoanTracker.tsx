"use client";

import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, HandCoins, History, Pencil, Plus, Trash2 } from "lucide-react";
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
import { formatIDR, formatThousands, parseThousands } from "@/lib/calculation";
import type { InternalLoan } from "@/lib/types";

type AddPayload = {
  sourceName: string;
  itemName: string;
  totalAmount: number;
  termMonths: number;
  monthlyInstallment: number;
};

type EditPayload = AddPayload;

type Props = {
  loans: InternalLoan[];
  savingsBuckets?: string[];
  onAddLoan: (payload: AddPayload) => Promise<void>;
  onPayInstallment: (id: string, options?: { amount?: number; note?: string }) => Promise<void>;
  onEditLoan: (id: string, payload: EditPayload) => Promise<void>;
  onDeletePayment?: (loanId: string, paymentId: string) => Promise<void>;
  onDeleteLoan: (id: string) => Promise<void>;
};

const EMPTY_FORM = {
  sourceName: "",
  itemName: "",
  totalAmount: "",
  termMonths: "12",
  monthlyInstallment: "",
};

type EditForm = {
  sourceName: string;
  itemName: string;
  totalAmount: string;
  termMonths: string;
  monthlyInstallment: string;
};

export function LoanTracker({
  loans,
  savingsBuckets = [],
  onAddLoan,
  onPayInstallment,
  onEditLoan,
  onDeletePayment,
  onDeleteLoan,
}: Props) {
  const [isEditingSection, setIsEditingSection] = useState(false);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [editing, setEditing] = useState<InternalLoan | null>(null);
  const [payingLoan, setPayingLoan] = useState<InternalLoan | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payNote, setPayNote] = useState("");
  const [expandedHistories, setExpandedHistories] = useState<Record<string, boolean>>({});
  const [editForm, setEditForm] = useState<EditForm>({
    sourceName: "",
    itemName: "",
    totalAmount: "0",
    termMonths: "0",
    monthlyInstallment: "0",
  });
  const [showLunas, setShowLunas] = useState(false);

  // Suggestions strictly from active savings allocation items
  const sourceSuggestions = useMemo(() => {
    return [...new Set(savingsBuckets.filter(Boolean))];
  }, [savingsBuckets]);

  const unpaid = loans.filter((loan) => loan.status === "BELUM_LUNAS");
  const lunas = loans.filter((loan) => loan.status === "LUNAS");
  const visibleLunas = showLunas ? lunas : lunas.slice(0, 3);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!form.sourceName.trim() || !form.itemName.trim()) {
      window.alert("Sumber tabungan dan nama item wajib diisi");
      return;
    }
    const total = Number(form.totalAmount) || 0;
    if (total <= 0) {
      window.alert("Total pinjaman harus lebih dari 0");
      return;
    }

    let term = Math.max(1, Number(form.termMonths) || 0);
    let installment = Number(form.monthlyInstallment) || 0;

    if (installment <= 0 && term > 0) {
      installment = Math.round(total / term);
    } else if (term <= 0 && installment > 0) {
      term = Math.ceil(total / installment);
    }

    setSubmitting(true);
    try {
      await onAddLoan({
        sourceName: form.sourceName.trim(),
        itemName: form.itemName.trim(),
        totalAmount: total,
        termMonths: term,
        monthlyInstallment: installment,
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
    });
  }

  function toggleHistory(id: string) {
    setExpandedHistories((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  async function handleEditSave(event: React.FormEvent) {
    event.preventDefault();
    if (!editing) return;
    if (!editForm.itemName.trim()) {
      window.alert("Nama item wajib diisi");
      return;
    }
    const total = Number(editForm.totalAmount) || 0;
    if (total <= 0) {
      window.alert("Total pinjaman harus lebih dari 0");
      return;
    }

    let term = Math.max(1, Number(editForm.termMonths) || 0);
    let installment = Number(editForm.monthlyInstallment) || 0;

    if (installment <= 0 && term > 0) {
      installment = Math.round(total / term);
    } else if (term <= 0 && installment > 0) {
      term = Math.ceil(total / installment);
    }

    setSubmitting(true);
    try {
      await onEditLoan(editing.id, {
        sourceName: editForm.sourceName.trim(),
        itemName: editForm.itemName.trim(),
        totalAmount: total,
        termMonths: term,
        monthlyInstallment: installment,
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

  function openPayModal(loan: InternalLoan) {
    setPayingLoan(loan);
    const payments = loan.payments || [];
    const totalPaid = payments.length > 0
      ? payments.reduce((sum, p) => sum + p.amount, 0)
      : loan.paidMonths * loan.monthlyInstallment;
    const remaining = Math.max(0, loan.totalAmount - totalPaid);
    
    // Default to monthly installment or remaining amount if less
    const defaultAmount = Math.min(loan.monthlyInstallment, remaining > 0 ? remaining : loan.monthlyInstallment);
    setPayAmount(String(defaultAmount));
    setPayNote("");
  }

  async function handleConfirmPayment(event: React.FormEvent) {
    event.preventDefault();
    if (!payingLoan) return;
    const amount = Number(payAmount) || 0;
    if (amount <= 0) {
      window.alert("Nominal pembayaran harus lebih dari 0");
      return;
    }
    setSubmitting(true);
    try {
      await onPayInstallment(payingLoan.id, {
        amount,
        note: payNote.trim() || undefined,
      });
      setPayingLoan(null);
    } catch (err) {
      window.alert(err instanceof Error ? err.message : "Gagal memproses pembayaran");
    } finally {
      setSubmitting(false);
    }
  }

  function renderLoan(loan: InternalLoan) {
    const isMultiMonth = loan.termMonths >= 2;
    const payments = loan.payments || [];
    const totalPaid = payments.length > 0
      ? payments.reduce((sum, p) => sum + p.amount, 0)
      : loan.paidMonths * loan.monthlyInstallment;
    const remaining = Math.max(0, loan.totalAmount - totalPaid);
    const progress =
      loan.totalAmount > 0
        ? Math.min(100, (totalPaid / loan.totalAmount) * 100)
        : 0;
    const isHistoryExpanded = !!expandedHistories[loan.id];

    return (
      <div key={loan.id} className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs transition-all hover:border-slate-300">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="font-semibold text-sm text-slate-900">{loan.itemName}</p>
            <p className="text-xs text-slate-500 mt-0.5">
              dari {loan.sourceName} •{" "}
              {loan.status === "LUNAS" ? (
                <span className="font-medium text-emerald-600">Lunas ({formatIDR(loan.totalAmount)})</span>
              ) : (
                <span className="font-medium text-slate-700">
                  {formatIDR(totalPaid)}/{formatIDR(loan.totalAmount)}{" "}
                  <span className="text-slate-400 font-normal">(Sisa: {formatIDR(remaining)})</span>
                </span>
              )}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <Badge
              variant={loan.status === "LUNAS" ? "default" : "secondary"}
              className={`rounded-lg text-[10px] px-2 py-0.5 font-bold ${
                loan.status === "LUNAS"
                  ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-50"
                  : "bg-amber-50 text-amber-700 hover:bg-amber-50"
              }`}
            >
              {loan.status === "LUNAS" ? "Lunas" : "Belum Lunas"}
            </Badge>
            {isEditingSection && (
              <>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-7 rounded-lg text-slate-400 hover:text-slate-700"
                  aria-label="Edit"
                  onClick={() => openEdit(loan)}
                >
                  <Pencil className="size-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-7 rounded-lg text-slate-400 hover:text-rose-600"
                  aria-label="Hapus"
                  onClick={() => handleDelete(loan)}
                >
                  <Trash2 className="size-3.5 text-rose-500" />
                </Button>
              </>
            )}
          </div>
        </div>

        {loan.status !== "LUNAS" && (
          <Progress value={progress} className="mt-3 h-1.5 bg-slate-100" />
        )}

        <div className="mt-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {isMultiMonth ? (() => {
                const paidCount = payments.length || loan.paidMonths;
                const isOverTerm = paidCount > loan.termMonths;
                return (
                  <p className="text-xs text-slate-500 tabular-nums">
                    <span className={`font-medium ${isOverTerm ? "text-amber-600" : "text-slate-700"}`}>
                      {paidCount}/{loan.termMonths} cicilan
                    </span>
                    {isOverTerm && (
                      <span className="ml-1 text-amber-500 text-[10px]">⚠ melebihi tenor</span>
                    )}
                    {" "}• {formatIDR(loan.monthlyInstallment)}/bln
                  </p>
                );
              })() : (
              <p className="text-xs text-slate-500 tabular-nums">
                {loan.status === "LUNAS" ? "Sudah lunas" : "1x Pembayaran"}
              </p>
            )}
            {payments.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                className="h-6 px-1.5 text-[11px] text-slate-400 hover:text-slate-700 rounded-md gap-1"
                onClick={() => toggleHistory(loan.id)}
              >
                <History className="size-3" />
                <span>{payments.length} log</span>
                {isHistoryExpanded ? <ChevronDown className="size-3" /> : <ChevronRight className="size-3" />}
              </Button>
            )}
          </div>
          {loan.status === "BELUM_LUNAS" && (
            <Button
              variant="outline"
              size="sm"
              className="h-7 text-xs rounded-xl font-medium text-emerald-700 border-emerald-200 hover:bg-emerald-50"
              onClick={() => openPayModal(loan)}
            >
              Bayar Kasbon
            </Button>
          )}
        </div>

        {/* Payment History Expandable List */}
        {isHistoryExpanded && payments.length > 0 && (
          <div className="mt-3 pt-3 border-t border-slate-100 space-y-1.5">
            <p className="text-[11px] font-semibold text-slate-600 mb-1 flex items-center gap-1">
              <History className="size-3 text-slate-400" /> Riwayat Pembayaran:
            </p>
            {payments.map((p) => {
              const paidDate = new Date(p.paidAt).toLocaleDateString("id-ID", {
                day: "numeric",
                month: "short",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              });
              return (
                <div
                  key={p.id}
                  className="text-xs bg-slate-50/80 rounded-xl px-2.5 py-2 border border-slate-100 space-y-0.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="font-semibold text-slate-800">
                        #{p.installmentNumber}:
                      </span>{" "}
                      <span className="font-medium text-slate-700">
                        {formatIDR(p.amount)}
                      </span>
                      <span className="text-[10px] text-slate-400 ml-1.5">
                        {paidDate}
                      </span>
                    </div>
                  </div>
                  {p.note && (
                    <p className="text-[11px] text-slate-500 italic pl-0.5">
                      "{p.note}"
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  return (
    <Card className={`rounded-3xl border border-slate-200/80 bg-white/80 backdrop-blur-md shadow-sm ${isEditingSection ? "ring-2 ring-emerald-500/20 border-emerald-500/30" : ""}`}>
      <CardHeader className="flex flex-col gap-1.5 p-6 pb-2">
        <div className="flex items-center justify-between gap-4 w-full">
          <div className="flex items-center gap-2">
            <HandCoins className="size-4 text-amber-500" />
            <CardTitle className="text-base font-bold text-slate-900">Kasbon Tabungan</CardTitle>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {isEditingSection ? (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 rounded-xl gap-1 text-xs"
                  onClick={() => {
                    setForm({
                      ...EMPTY_FORM,
                      sourceName: sourceSuggestions[0] ?? "",
                    });
                    setOpen(true);
                  }}
                >
                  <Plus className="size-3.5" /> Tambah
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 px-2.5 rounded-xl text-xs text-slate-600 hover:text-slate-900"
                  onClick={() => setIsEditingSection(false)}
                >
                  Selesai
                </Button>
              </>
            ) : (
              <Button
                variant="ghost"
                size="icon"
                className="size-8 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                title="Kelola Kasbon"
                onClick={() => setIsEditingSection(true)}
              >
                <Pencil className="size-4" />
              </Button>
            )}
          </div>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent className="sm:max-w-md rounded-3xl border border-slate-200/80 bg-white/95 p-0 shadow-2xl backdrop-blur-xl overflow-hidden">
            <form id="add-loan-form" onSubmit={handleSubmit} noValidate className="flex flex-col flex-1">
              <DialogHeader className="p-6 pb-2 border-b border-slate-100">
                <DialogTitle className="text-xl font-bold text-slate-900">Tambah Kasbon</DialogTitle>
                <DialogDescription className="text-xs text-slate-500">
                  Catat pinjaman internal dari pos tabungan sendiri.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 p-6 py-4">
                <div className="space-y-2">
                  <Label htmlFor="loan-source">Sumber Tabungan</Label>
                  {sourceSuggestions.length > 0 ? (
                    <div className="space-y-2">
                      <Select
                        value={
                          sourceSuggestions.includes(form.sourceName)
                            ? form.sourceName
                            : "CUSTOM"
                        }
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
                          <SelectItem value="CUSTOM">+ Sumber Baru...</SelectItem>
                        </SelectContent>
                      </Select>
                      {(!sourceSuggestions.includes(form.sourceName) || form.sourceName === "") && (
                        <Input
                          id="loan-source"
                          placeholder="Ketik sumber kasbon baru (e.g., Tabungan Rumah)"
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

                <div className="space-y-2">
                  <Label htmlFor="loan-total">Total Pinjaman</Label>
                  <Input
                    id="loan-total"
                    type="text"
                    inputMode="numeric"
                    placeholder="5.000.000"
                    className="rounded-xl border-slate-300"
                    value={formatThousands(form.totalAmount)}
                    onChange={(event) => {
                      const clean = parseThousands(event.target.value);
                      const total = Number(clean) || 0;
                      const term = Number(form.termMonths) || 1;
                      setForm({
                        ...form,
                        totalAmount: clean,
                        monthlyInstallment:
                          total > 0 && term > 0
                            ? String(Math.round(total / term))
                            : form.monthlyInstallment,
                      });
                    }}
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="loan-term">Tenor (bulan)</Label>
                    <Input
                      id="loan-term"
                      type="number"
                      min={1}
                      placeholder="12"
                      className="rounded-xl border-slate-300"
                      value={form.termMonths}
                      onChange={(event) => {
                        const termVal = event.target.value;
                        const termNum = Number(termVal) || 0;
                        const total = Number(form.totalAmount) || 0;
                        setForm({
                          ...form,
                          termMonths: termVal,
                          monthlyInstallment:
                            total > 0 && termNum > 0
                              ? String(Math.round(total / termNum))
                              : form.monthlyInstallment,
                        });
                      }}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="loan-installment">Cicilan per Bulan</Label>
                    <Input
                      id="loan-installment"
                      type="text"
                      inputMode="numeric"
                      placeholder="420.000"
                      className="rounded-xl border-slate-300"
                      value={formatThousands(form.monthlyInstallment)}
                      onChange={(event) => {
                        const clean = parseThousands(event.target.value);
                        const instVal = Number(clean) || 0;
                        const total = Number(form.totalAmount) || 0;
                        setForm({
                          ...form,
                          monthlyInstallment: clean,
                          termMonths:
                            total > 0 && instVal > 0
                              ? String(Math.ceil(total / instVal))
                              : form.termMonths,
                        });
                      }}
                    />
                  </div>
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
            Tidak ada kasbon berjalan
          </p>
        )}
        {unpaid.map(renderLoan)}

        {lunas.length > 0 && (
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => setShowLunas(!showLunas)}
              className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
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
                {sourceSuggestions.length > 0 ? (
                  <div className="space-y-2">
                    <Select
                      value={
                        sourceSuggestions.includes(editForm.sourceName)
                          ? editForm.sourceName
                          : "CUSTOM"
                      }
                      onValueChange={(val) => {
                        if (val === "CUSTOM") {
                          setEditForm({ ...editForm, sourceName: "" });
                        } else {
                          setEditForm({ ...editForm, sourceName: val });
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
                        <SelectItem value="CUSTOM">+ Sumber Baru...</SelectItem>
                      </SelectContent>
                    </Select>
                    {(!sourceSuggestions.includes(editForm.sourceName) || editForm.sourceName === "") && (
                      <Input
                        id="loan-edit-source"
                        placeholder="Ketik sumber kasbon baru (e.g., Tabungan Rumah)"
                        className="rounded-xl border-slate-300"
                        value={editForm.sourceName}
                        onChange={(event) =>
                          setEditForm({ ...editForm, sourceName: event.target.value })
                        }
                      />
                    )}
                  </div>
                ) : (
                  <Input
                    id="loan-edit-source"
                    placeholder="e.g., Tabungan Rumah"
                    className="rounded-xl border-slate-300"
                    value={editForm.sourceName}
                    onChange={(event) =>
                      setEditForm({ ...editForm, sourceName: event.target.value })
                    }
                  />
                )}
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

              <div className="space-y-2">
                <Label htmlFor="loan-edit-total">Total Pinjaman</Label>
                <Input
                  id="loan-edit-total"
                  type="text"
                  inputMode="numeric"
                  className="rounded-xl border-slate-300"
                  value={formatThousands(editForm.totalAmount)}
                  onChange={(event) => {
                    const clean = parseThousands(event.target.value);
                    const total = Number(clean) || 0;
                    const term = Number(editForm.termMonths) || 1;
                    setEditForm({
                      ...editForm,
                      totalAmount: clean,
                      monthlyInstallment:
                        total > 0 && term > 0
                          ? String(Math.round(total / term))
                          : editForm.monthlyInstallment,
                    });
                  }}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="loan-edit-term">Tenor (bulan)</Label>
                  <Input
                    id="loan-edit-term"
                    type="number"
                    min={1}
                    className="rounded-xl border-slate-300"
                    value={editForm.termMonths}
                    onChange={(event) => {
                      const termVal = event.target.value;
                      const termNum = Number(termVal) || 0;
                      const total = Number(editForm.totalAmount) || 0;
                      setEditForm({
                        ...editForm,
                        termMonths: termVal,
                        monthlyInstallment:
                          total > 0 && termNum > 0
                            ? String(Math.round(total / termNum))
                            : editForm.monthlyInstallment,
                      });
                    }}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="loan-edit-installment">Cicilan per Bulan</Label>
                  <Input
                    id="loan-edit-installment"
                    type="text"
                    inputMode="numeric"
                    className="rounded-xl border-slate-300"
                    value={formatThousands(editForm.monthlyInstallment)}
                    onChange={(event) => {
                      const clean = parseThousands(event.target.value);
                      const instVal = Number(clean) || 0;
                      const total = Number(editForm.totalAmount) || 0;
                      setEditForm({
                        ...editForm,
                        monthlyInstallment: clean,
                        termMonths:
                          total > 0 && instVal > 0
                            ? String(Math.ceil(total / instVal))
                            : editForm.termMonths,
                      });
                    }}
                  />
                </div>
              </div>

              {editing && (editing.payments || []).length > 0 && (
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <Label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                    <History className="size-3.5 text-amber-500" /> Riwayat Pembayaran ({(editing.payments || []).length} kali terbayar)
                  </Label>
                  <p className="text-[11px] text-slate-400">
                    Untuk mengubah status terbayar, Anda dapat menghapus salah satu log pembayaran di bawah:
                  </p>
                  <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
                    {(editing.payments || []).map((p) => {
                      const paidDate = new Date(p.paidAt).toLocaleDateString("id-ID", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      });
                      return (
                        <div
                          key={p.id}
                          className="flex items-center justify-between text-xs bg-slate-50 rounded-xl px-2.5 py-1.5 border border-slate-200/60"
                        >
                          <div>
                            <span className="font-semibold text-slate-800">
                              Cicilan #{p.installmentNumber}:
                            </span>{" "}
                            <span className="font-medium text-slate-700">
                              {formatIDR(p.amount)}
                            </span>
                            <span className="text-[10px] text-slate-400 ml-2">
                              ({paidDate})
                            </span>
                          </div>
                          {onDeletePayment && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="size-6 text-slate-400 hover:text-rose-600 rounded-md"
                              title="Hapus / batalkan pembayaran ini"
                              onClick={() => {
                                if (window.confirm(`Hapus catatan pembayaran cicilan #${p.installmentNumber}?`)) {
                                  void onDeletePayment(editing.id, p.id);
                                  setEditing((prev) =>
                                    prev
                                      ? {
                                          ...prev,
                                          payments: (prev.payments || []).filter((item) => item.id !== p.id),
                                          paidMonths: Math.max(0, (prev.paidMonths || 1) - 1),
                                        }
                                      : null,
                                  );
                                }
                              }}
                            >
                              <Trash2 className="size-3 text-rose-400 hover:text-rose-600" />
                            </Button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </form>
          <DialogFooter className="p-5 px-6 pb-6 border-t border-slate-100/80 bg-slate-50/90 rounded-b-3xl">
            <Button type="submit" form="edit-loan-form" className="rounded-xl px-6 py-2.5 font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs" disabled={submitting}>
              Simpan Perubahan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal Bayar Kasbon (Nominal Custom & Quick Action) */}
      <Dialog open={payingLoan !== null} onOpenChange={(open) => !open && setPayingLoan(null)}>
        <DialogContent className="sm:max-w-md rounded-3xl border border-slate-200/80 bg-white/95 p-0 shadow-2xl backdrop-blur-xl overflow-hidden">
          {payingLoan && (
            <form onSubmit={handleConfirmPayment} noValidate className="flex flex-col flex-1">
              <DialogHeader className="p-6 pb-2 border-b border-slate-100">
                <DialogTitle className="text-xl font-bold text-slate-900">Bayar Kasbon</DialogTitle>
                <DialogDescription className="text-xs text-slate-500">
                  Bayar cicilan atau masukkan nominal custom untuk pinjaman <strong>{payingLoan.itemName}</strong>.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 p-6 py-4">
                {/* Summary Info */}
                {(() => {
                  const payments = payingLoan.payments || [];
                  const totalPaid = payments.length > 0
                    ? payments.reduce((sum, p) => sum + p.amount, 0)
                    : payingLoan.paidMonths * payingLoan.monthlyInstallment;
                  const remaining = Math.max(0, payingLoan.totalAmount - totalPaid);
                  return (
                    <div className="rounded-2xl bg-slate-50 p-3.5 border border-slate-100 space-y-2">
                      <div className="flex justify-between text-xs text-slate-600">
                        <span>Total Pinjaman:</span>
                        <span className="font-semibold text-slate-800">{formatIDR(payingLoan.totalAmount)}</span>
                      </div>
                      <div className="flex justify-between text-xs text-slate-600">
                        <span>Sudah Terbayar:</span>
                        <span className="font-semibold text-emerald-600">{formatIDR(totalPaid)}</span>
                      </div>
                      <div className="flex justify-between text-xs text-slate-600 border-t border-slate-200/60 pt-1.5 font-medium">
                        <span>Sisa Pinjaman:</span>
                        <span className="font-bold text-amber-700">{formatIDR(remaining)}</span>
                      </div>
                    </div>
                  );
                })()}

                {/* Quick Selection Buttons */}
                {(() => {
                  const payments = payingLoan.payments || [];
                  const totalPaid = payments.length > 0
                    ? payments.reduce((sum, p) => sum + p.amount, 0)
                    : payingLoan.paidMonths * payingLoan.monthlyInstallment;
                  const remaining = Math.max(0, payingLoan.totalAmount - totalPaid);
                  return (
                    <div className="space-y-1.5">
                      <Label className="text-xs text-slate-500">Pilihan Cepat:</Label>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-8 rounded-xl text-xs font-medium"
                          onClick={() => setPayAmount(String(payingLoan.monthlyInstallment))}
                        >
                          1x Cicilan ({formatIDR(payingLoan.monthlyInstallment)})
                        </Button>
                        {remaining > 0 && remaining !== payingLoan.monthlyInstallment && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-8 rounded-xl text-xs font-medium text-amber-800 border-amber-200 bg-amber-50/50 hover:bg-amber-100/50"
                            onClick={() => setPayAmount(String(remaining))}
                          >
                            Lunasi Sisa ({formatIDR(remaining)})
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {/* Custom Amount Input */}
                <div className="space-y-2">
                  <Label htmlFor="pay-amount">Nominal yang Dibayarkan (Rp)</Label>
                  <Input
                    id="pay-amount"
                    type="text"
                    inputMode="numeric"
                    placeholder="Contoh: 500.000"
                    className="rounded-xl border-slate-300 font-semibold text-slate-900"
                    value={formatThousands(payAmount)}
                    onChange={(e) => setPayAmount(parseThousands(e.target.value))}
                    required
                  />
                </div>

                {/* Optional Note */}
                <div className="space-y-2">
                  <Label htmlFor="pay-note">Catatan Pembayaran (Opsional)</Label>
                  <Input
                    id="pay-note"
                    placeholder="Contoh: Pembayaran cicilan ke-2 via transfer"
                    className="rounded-xl border-slate-300"
                    value={payNote}
                    onChange={(e) => setPayNote(e.target.value)}
                  />
                </div>
              </div>
              <DialogFooter className="p-5 px-6 pb-6 border-t border-slate-100/80 bg-slate-50/90 rounded-b-3xl">
                <Button
                  type="submit"
                  className="rounded-xl px-6 py-2.5 font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs"
                  disabled={submitting || !payAmount || Number(payAmount) <= 0}
                >
                  {submitting ? "Memproses..." : "Konfirmasi Pembayaran"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
}
