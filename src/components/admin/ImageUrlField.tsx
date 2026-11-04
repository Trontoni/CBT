import { ImageIcon, Link2, X } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { isValidUrl } from "@/lib/utils";

/**
 * Input gambar via direct link. Satu gambar disimpan di satu kolom,
 * sehingga tidak pernah tampil dua kali di UI peserta.
 */
export function ImageUrlField({
  label = "URL gambar",
  value,
  onChange,
  id,
  hint,
}: {
  label?: string;
  value: string | null;
  onChange: (value: string | null) => void;
  id?: string;
  hint?: string;
}) {
  const [draft, setDraft] = useState(value ?? "");
  const [invalid, setInvalid] = useState(false);

  const trimmed = draft.trim();

  function commit(next: string) {
    setDraft(next);
    if (!next.trim()) {
      setInvalid(false);
      onChange(null);
      return;
    }
    if (isValidUrl(next.trim())) {
      setInvalid(false);
      onChange(next.trim());
    } else {
      setInvalid(true);
    }
  }

  return (
    <Field
      label={label}
      htmlFor={id}
      hint={hint ?? "Tempel tautan langsung (https://…) ke gambar JPG/PNG."}
      error={invalid ? "URL tidak valid, gunakan tautan http/https." : null}
      action={
        value ? (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-6 px-2 text-[11px] text-destructive"
            onClick={() => commit("")}
          >
            <X className="h-3 w-3" /> Hapus
          </Button>
        ) : null
      }
    >
      <div className="flex items-center gap-2">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded border bg-muted text-muted-foreground">
          <Link2 className="h-4 w-4" />
        </span>
        <Input
          id={id}
          value={draft}
          placeholder="https://contoh.com/gambar.png"
          onChange={(event) => commit(event.target.value)}
          onBlur={() => commit(trimmed)}
          className="font-mono text-xs"
        />
      </div>

      {value && !invalid && (
        <div className="mt-2 flex items-center gap-2 rounded-md border bg-muted/30 p-2">
          <img
            src={value}
            alt="Pratinjau"
            className="h-16 w-16 rounded border bg-white object-contain"
          />
          <p className="min-w-0 flex-1 break-all text-[11px] text-muted-foreground">
            {value}
          </p>
          <ImageIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
        </div>
      )}
    </Field>
  );
}
