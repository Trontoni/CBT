import { Info, Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { ImageUrlField } from "@/components/admin/ImageUrlField";
import { RichTextEditor } from "@/components/editor/RichTextEditor";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, Spinner } from "@/components/ui/field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  OPTION_IDS,
  blankOptions,
  normalizeQuestionForSave,
  validateQuestionInput,
} from "@/lib/question";
import { supabase } from "@/lib/supabase";
import {
  QUESTION_TYPES,
  QUESTION_TYPE_LABEL,
  type Question,
  type QuestionOption,
  type QuestionType,
} from "@/lib/types";

export function QuestionEditor({
  open,
  onOpenChange,
  packageId,
  question,
  defaultCategory,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  packageId: string;
  question: Question | null;
  defaultCategory: string;
  onSaved: () => void;
}) {
  const [category, setCategory] = useState(defaultCategory || "TWK");
  const [type, setType] = useState<QuestionType>("multiple_choice");
  const [questionText, setQuestionText] = useState("");
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [explanation, setExplanation] = useState("");
  const [scoreWeight, setScoreWeight] = useState(1);
  const [options, setOptions] = useState<QuestionOption[]>(blankOptions("multiple_choice"));
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;

    if (question) {
      setCategory(question.category);
      setType(question.type);
      setQuestionText(question.question_text);
      setImageUrl(question.image_url);
      setExplanation(question.explanation ?? "");
      setScoreWeight(Number(question.score_weight ?? 1));
      setOptions(
        question.options.map((option) => ({
          ...option,
          image_url: option.image_url ?? null,
          weight: Number(option.weight ?? 1),
        })),
      );
    } else {
      setCategory(defaultCategory || "TWK");
      setType("multiple_choice");
      setQuestionText("");
      setImageUrl(null);
      setExplanation("");
      setScoreWeight(1);
      setOptions(blankOptions("multiple_choice"));
    }
    setErrors([]);
  }, [open, question, defaultCategory]);

  function changeType(nextType: QuestionType) {
    setType(nextType);
    setOptions(blankOptions(nextType));
  }

  function updateOption(id: string, patch: Partial<QuestionOption>) {
    setOptions((previous) =>
      previous.map((option) => (option.id === id ? { ...option, ...patch } : option)),
    );
  }

  function toggleCorrect(id: string) {
    setOptions((previous) => {
      if (type === "complex_multiple_choice") {
        return previous.map((option) =>
          option.id === id ? { ...option, is_correct: !option.is_correct } : option,
        );
      }
      return previous.map((option) => ({
        ...option,
        is_correct: option.id === id,
      }));
    });
  }

  function addOption() {
    const nextId = OPTION_IDS[options.length];
    if (!nextId) return;
    setOptions((previous) => [
      ...previous,
      { id: nextId, text: "", image_url: null, is_correct: false, weight: 1 },
    ]);
  }

  function removeOption(id: string) {
    if (options.length <= 2) return;
    setOptions((previous) => previous.filter((option) => option.id !== id));
  }

  async function handleSave() {
    const input = {
      category,
      type,
      question_text: questionText,
      image_url: imageUrl,
      explanation,
      score_weight: scoreWeight,
      options,
    };

    const validation = validateQuestionInput(input);
    if (validation.length > 0) {
      setErrors(validation);
      return;
    }

    setErrors([]);
    setSaving(true);

    const payload = {
      ...normalizeQuestionForSave(input),
      package_id: packageId,
    };

    const { error } = question
      ? await supabase.from("questions").update(payload).eq("id", question.id)
      : await supabase.from("questions").insert(payload);

    setSaving(false);

    if (error) {
      toast.error(`Gagal menyimpan soal: ${error.message}`);
      return;
    }

    toast.success(question ? "Soal diperbarui." : "Soal ditambahkan.");
    onSaved();
    onOpenChange(false);
  }

  const isWeighted = type === "weighted_scale";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle>{question ? "Ubah soal" : "Tambah soal"}</DialogTitle>
          <DialogDescription>
            Gunakan LaTeX dengan $...$ untuk rumus. Gambar memakai tautan langsung.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Kategori" htmlFor="q-category">
            <Input
              id="q-category"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              placeholder="TWK / TIU / TKP"
            />
          </Field>
          <Field label="Tipe soal" htmlFor="q-type">
            <Select
              id="q-type"
              value={type}
              onChange={(event) => changeType(event.target.value as QuestionType)}
            >
              {QUESTION_TYPES.map((item) => (
                <option key={item} value={item}>
                  {QUESTION_TYPE_LABEL[item]}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="Bobot soal"
            htmlFor="q-weight"
            hint="Pengali nilai soal ini."
          >
            <Input
              id="q-weight"
              type="number"
              min={0.1}
              step={0.1}
              value={scoreWeight}
              onChange={(event) => setScoreWeight(Number(event.target.value))}
            />
          </Field>
        </div>

        <Field label="Teks soal">
          <RichTextEditor
            value={questionText}
            onChange={setQuestionText}
            placeholder="Tulis pertanyaan…"
          />
        </Field>

        <ImageUrlField
          label="Gambar soal (direct link)"
          value={imageUrl}
          onChange={setImageUrl}
          id="q-image"
          hint="Tampil satu kali di bawah teks soal. Kosongkan bila tidak ada gambar."
        />

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label>Pilihan jawaban &amp; bobot</Label>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={addOption}
              disabled={options.length >= OPTION_IDS.length}
            >
              <Plus /> Opsi
            </Button>
          </div>

          <div className="flex items-start gap-2 rounded-md bg-muted/50 p-2 text-[11px] text-muted-foreground">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <p>
              {isWeighted
                ? "TKP: nilai peserta = bobot opsi yang dipilih. Isi bobot 1–5 sesuai tingkat efektivitas."
                : "PG/Benar-Salah: nilai diambil dari bobot opsi kunci. PG kompleks: skor parsial (benar menambah, salah mengurangi)."}
            </p>
          </div>

          {options.map((option, index) => (
            <div key={option.id} className="rounded-md border p-3">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-full border bg-muted text-xs font-semibold">
                  {option.id}
                </span>

                {isWeighted ? (
                  <span className="text-[11px] text-muted-foreground">
                    Skor opsi
                  </span>
                ) : (
                  <label className="flex items-center gap-1.5 text-xs">
                    <input
                      type={type === "complex_multiple_choice" ? "checkbox" : "radio"}
                      name="correct-option"
                      checked={Boolean(option.is_correct)}
                      onChange={() => toggleCorrect(option.id)}
                      className="h-3.5 w-3.5 accent-[hsl(var(--primary))]"
                    />
                    Kunci
                  </label>
                )}

                <div className="ml-auto flex items-center gap-2">
                  <Label
                    htmlFor={`weight-${option.id}`}
                    className="text-[11px] text-muted-foreground"
                  >
                    Bobot
                  </Label>
                  <Input
                    id={`weight-${option.id}`}
                    type="number"
                    min={0}
                    step={0.5}
                    value={option.weight ?? 1}
                    onChange={(event) =>
                      updateOption(option.id, { weight: Number(event.target.value) })
                    }
                    className="h-7 w-16 text-xs"
                  />
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7 text-destructive"
                    disabled={options.length <= 2}
                    onClick={() => removeOption(option.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>

              <Textarea
                value={option.text}
                onChange={(event) => updateOption(option.id, { text: event.target.value })}
                placeholder={`Teks opsi ${option.id} (boleh HTML/LaTeX)`}
                className="mt-2 min-h-[56px] text-sm"
              />

              <div className="mt-2">
                <ImageUrlField
                  label={`Gambar opsi ${option.id} (direct link)`}
                  value={option.image_url ?? null}
                  onChange={(value) => updateOption(option.id, { image_url: value })}
                  id={`option-image-${index}`}
                  hint="Opsional."
                />
              </div>
            </div>
          ))}
        </div>

        <Field label="Pembahasan">
          <RichTextEditor
            value={explanation}
            onChange={setExplanation}
            placeholder="Penjelasan jawaban benar…"
          />
        </Field>

        {errors.length > 0 && (
          <ul className="space-y-1 rounded-md bg-destructive/10 p-3 text-xs text-destructive">
            {errors.map((message) => (
              <li key={message}>• {message}</li>
            ))}
          </ul>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button onClick={() => void handleSave()} disabled={saving}>
            {saving && <Spinner />} Simpan soal
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
