"use client";

import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatMonthYear } from "@/lib/calculation";
import type { PeriodSummary } from "@/lib/types";

type Props = {
  periods: PeriodSummary[];
  currentMonthYear: string;
  onSelect: (monthYear: string) => void;
  onNewPeriod: () => void;
  onDeletePeriod: () => void;
};

export function MonthSelector({
  periods,
  currentMonthYear,
  onSelect,
  onNewPeriod,
  onDeletePeriod,
}: Props) {
  return (
    <div className="flex items-center gap-2">
      <Select value={currentMonthYear} onValueChange={onSelect}>
        <SelectTrigger className="w-[210px] rounded-md border-border shadow-xs font-semibold" aria-label="Pilih bulan">
          <SelectValue placeholder="Pilih bulan" />
        </SelectTrigger>
        <SelectContent className="rounded-lg">
          {periods.map((period) => (
            <SelectItem key={period.id} value={period.monthYear}>
              {formatMonthYear(period.monthYear)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button
        variant="outline"
        size="icon"
        className="size-9 rounded-md border-border shadow-xs hover:bg-accent hover:text-foreground transition-all"
        onClick={onNewPeriod}
        aria-label="Buat periode baru"
        title="Buat Periode Baru"
      >
        <Plus className="size-4" />
      </Button>
      <Button
        variant="outline"
        size="icon"
        className="size-9 rounded-md border-border shadow-xs hover:bg-rose-50 hover:border-rose-300 transition-all disabled:opacity-40"
        onClick={onDeletePeriod}
        disabled={!currentMonthYear}
        aria-label="Hapus periode ini"
        title={
          currentMonthYear
            ? `Hapus periode ${formatMonthYear(currentMonthYear)}`
            : "Hapus periode"
        }
      >
        <Trash2 className="size-4 text-muted-foreground hover:text-destructive" />
      </Button>
    </div>
  );
}
