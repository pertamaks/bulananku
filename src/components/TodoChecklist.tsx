"use client";

import { useState } from "react";
import { ListChecks, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import type { MonthlyTodo } from "@prisma/client";

type Props = {
  todos: MonthlyTodo[];
  onToggle: (id: string) => void;
  onRename: (id: string, taskName: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
};

export function TodoChecklist({ todos, onToggle, onRename, onDelete }: Props) {
  const [editing, setEditing] = useState<MonthlyTodo | null>(null);
  const [taskName, setTaskName] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const doneCount = todos.filter((todo) => todo.isDone).length;

  function openEdit(todo: MonthlyTodo) {
    setEditing(todo);
    setTaskName(todo.taskName);
  }

  async function handleSave(event: React.FormEvent) {
    event.preventDefault();
    if (!editing) return;
    if (!taskName.trim()) {
      window.alert("Nama tugas wajib diisi");
      return;
    }
    setSubmitting(true);
    try {
      await onRename(editing.id, taskName.trim());
      setEditing(null);
    } catch (err) {
      window.alert(err instanceof Error ? err.message : "Gagal menyimpan");
    } finally {
      setSubmitting(false);
    }
  }

  function handleDelete(todo: MonthlyTodo) {
    if (window.confirm(`Hapus tugas "${todo.taskName}" dari periode ini?`)) {
      void onDelete(todo.id).catch((err: unknown) =>
        window.alert(err instanceof Error ? err.message : "Gagal menghapus"),
      );
    }
  }

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle className="flex items-center gap-2 text-base">
          <ListChecks className="size-4" /> To-Do Awal Bulan
        </CardTitle>
        <span className="text-xs text-muted-foreground">
          {doneCount}/{todos.length} selesai
        </span>
      </CardHeader>
      <CardContent className="space-y-2">
        {todos.map((todo) => (
          <div key={todo.id} className="group flex items-center gap-3 rounded-md px-2 py-1.5 hover:bg-muted/50">
            <label className="flex flex-1 cursor-pointer items-center gap-3">
              <Checkbox
                checked={todo.isDone}
                onCheckedChange={() => onToggle(todo.id)}
              />
              <span
                className={
                  todo.isDone ? "text-muted-foreground line-through" : undefined
                }
              >
                {todo.taskName}
              </span>
            </label>
            <div className="flex gap-1 opacity-0 transition-opacity group-hover:opacity-100">
              <Button
                variant="ghost"
                size="icon"
                className="size-7"
                aria-label="Edit"
                onClick={() => openEdit(todo)}
              >
                <Pencil className="size-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="size-7"
                aria-label="Hapus"
                onClick={() => handleDelete(todo)}
              >
                <Trash2 className="size-3.5 text-red-500" />
              </Button>
            </div>
          </div>
        ))}
        {todos.length === 0 && (
          <p className="text-center text-sm text-muted-foreground">
            Belum ada tugas
          </p>
        )}
      </CardContent>

      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="sm:max-w-md">
          <form onSubmit={handleSave} noValidate>
            <DialogHeader>
              <DialogTitle>Edit Tugas</DialogTitle>
              <DialogDescription>
                Ubah nama tugas untuk periode ini.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="todo-edit-name">Nama Tugas</Label>
                <Input
                  id="todo-edit-name"
                  value={taskName}
                  onChange={(event) => setTaskName(event.target.value)}
                  required
                />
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
