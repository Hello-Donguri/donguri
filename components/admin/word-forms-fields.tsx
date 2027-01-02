"use client";

import { useState } from "react";
import { GripVertical } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTranslations } from "@/components/i18n/locale-provider";

// Repeatable "Forms" (conjugations/inflections) and "Examples" (sentence
// pairs) sections for the word create/edit forms. Submitted as indexed
// FormData fields (`forms.0.labelEn`, `examples.0.formClientId`, ...) parsed
// server-side by `replaceWordFormsAndExamples` in
// lib/actions/admin-content.ts. `clientId` has no meaning to the database —
// it's generated here purely to let an example row's "which form is this?"
// dropdown reference a form row that may not have a real id yet (a form
// being added in this same submission, on create especially).

type FormRow = { clientId: string; labelEn: string; labelJa: string; value: string };
type ExampleRow = {
  clientId: string;
  en: string;
  ja: string;
  romanization: string;
  enHighlight: string;
  jaHighlight: string;
  formClientId: string;
};

export type WordFormsFieldsInitialForm = { id: string; labelEn: string; labelJa: string; value: string };
export type WordFormsFieldsInitialExample = {
  id: string;
  formId: string | null;
  en: string;
  ja: string;
  romanization: string | null;
  enHighlight: string | null;
  jaHighlight: string | null;
};

type WordFormsFieldsProps = {
  initialForms?: WordFormsFieldsInitialForm[];
  initialExamples?: WordFormsFieldsInitialExample[];
};

let rowSeq = 0;
function newClientId(): string {
  rowSeq += 1;
  return `new-${rowSeq}`;
}

const inputClass =
  "rounded-lg border border-sumi/15 bg-washi px-3 py-2 text-sm text-sumi placeholder:text-sumi-soft/50 outline-none transition focus:border-ai focus:ring-2 focus:ring-ai-soft";

export function WordFormsFields({
  initialForms = [],
  initialExamples = [],
}: WordFormsFieldsProps) {
  const t = useTranslations();
  const [forms, setForms] = useState<FormRow[]>(
    initialForms.map((form) => ({ clientId: form.id, ...form })),
  );
  const [examples, setExamples] = useState<ExampleRow[]>(
    initialExamples.map((example) => ({
      clientId: example.id,
      en: example.en,
      ja: example.ja,
      romanization: example.romanization ?? "",
      enHighlight: example.enHighlight ?? "",
      jaHighlight: example.jaHighlight ?? "",
      formClientId: example.formId ?? "",
    })),
  );

  const addForm = () =>
    setForms((current) => [
      ...current,
      { clientId: newClientId(), labelEn: "", labelJa: "", value: "" },
    ]);

  const removeForm = (clientId: string) => {
    setForms((current) => current.filter((row) => row.clientId !== clientId));
    setExamples((current) =>
      current.map((row) => (row.formClientId === clientId ? { ...row, formClientId: "" } : row)),
    );
  };

  // Forms are saved in the order shown (their position on the lesson), so
  // reordering is just moving the row. Dragged by its grip — `armedId` makes
  // only that row draggable, so text in the inputs still selects normally —
  // and the grip's arrow keys move it one place for the keyboard.
  const [armedId, setArmedId] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const moveForm = (clientId: string, toIndex: number) =>
    setForms((current) => {
      const from = current.findIndex((row) => row.clientId === clientId);
      if (from === -1 || toIndex < 0 || toIndex >= current.length || from === toIndex) return current;
      const next = [...current];
      const [row] = next.splice(from, 1);
      next.splice(toIndex, 0, row);
      return next;
    });

  const updateForm = (clientId: string, field: keyof Omit<FormRow, "clientId">, value: string) =>
    setForms((current) =>
      current.map((row) => (row.clientId === clientId ? { ...row, [field]: value } : row)),
    );

  const addExample = () =>
    setExamples((current) => [
      ...current,
      {
        clientId: newClientId(),
        en: "",
        ja: "",
        romanization: "",
        enHighlight: "",
        jaHighlight: "",
        formClientId: "",
      },
    ]);

  const removeExample = (clientId: string) =>
    setExamples((current) => current.filter((row) => row.clientId !== clientId));

  const updateExample = (clientId: string, field: keyof Omit<ExampleRow, "clientId">, value: string) =>
    setExamples((current) =>
      current.map((row) => (row.clientId === clientId ? { ...row, [field]: value } : row)),
    );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-sumi-soft">
            {t("admin_word_forms.forms_label", "Forms")}{" "}
            <span className="opacity-70">
              {t("admin_word_forms.forms_hint", "(conjugations/inflections, optional)")}
            </span>
          </span>
          <button
            type="button"
            onClick={addForm}
            className="text-sm font-medium text-ai-dark transition hover:text-ai"
          >
            {t("admin_word_forms.add_form", "+ Add form")}
          </button>
        </div>

        {forms.map((form, index) => (
          <div
            key={form.clientId}
            draggable={armedId === form.clientId}
            onDragStart={(event) => {
              event.dataTransfer.effectAllowed = "move";
              // Firefox won't start a drag without some data.
              event.dataTransfer.setData("text/plain", form.clientId);
              setDraggingId(form.clientId);
            }}
            onDragOver={(event) => {
              if (!draggingId) return;
              event.preventDefault();
              event.dataTransfer.dropEffect = "move";
              if (draggingId !== form.clientId) moveForm(draggingId, index);
            }}
            onDrop={(event) => event.preventDefault()}
            onDragEnd={() => {
              setDraggingId(null);
              setArmedId(null);
            }}
            className={`grid grid-cols-[auto_1fr] gap-2 rounded-lg border bg-washi p-3 transition-opacity sm:grid-cols-[auto_1fr_1fr_1fr_auto] sm:items-end ${
              draggingId === form.clientId ? "border-ai opacity-50" : "border-sumi/10"
            }`}
          >
            <input type="hidden" name={`forms.${index}.clientId`} value={form.clientId} />
            <button
              type="button"
              onPointerDown={() => setArmedId(form.clientId)}
              onPointerUp={() => setArmedId(null)}
              onKeyDown={(event) => {
                if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
                event.preventDefault();
                moveForm(form.clientId, index + (event.key === "ArrowUp" ? -1 : 1));
              }}
              aria-label={t("admin_word_forms.reorder_form", "Drag to reorder, or use the arrow keys")}
              title={t("admin_word_forms.reorder_form", "Drag to reorder, or use the arrow keys")}
              className="row-span-3 flex h-9 w-7 cursor-grab items-center justify-center self-center rounded-md text-sumi-soft transition hover:bg-sumi/5 hover:text-sumi active:cursor-grabbing sm:row-span-1 sm:self-end"
            >
              <GripVertical aria-hidden className="h-4 w-4" />
            </button>
            <label className="flex flex-col gap-1 text-xs text-sumi-soft">
              {t("admin_word_forms.label_en", "Label (English)")}
              <input
                name={`forms.${index}.labelEn`}
                value={form.labelEn}
                onChange={(event) => updateForm(form.clientId, "labelEn", event.target.value)}
                placeholder="e.g. Past simple"
                className={inputClass}
              />
            </label>
            <label className="flex flex-col gap-1 text-xs text-sumi-soft">
              {t("admin_word_forms.label_ja", "Label (Japanese)")}
              <input
                name={`forms.${index}.labelJa`}
                value={form.labelJa}
                onChange={(event) => updateForm(form.clientId, "labelJa", event.target.value)}
                placeholder="例：過去形"
                className={inputClass}
              />
            </label>
            <label className="flex flex-col gap-1 text-xs text-sumi-soft">
              {t("admin_word_forms.value", "Value")}
              <input
                name={`forms.${index}.value`}
                value={form.value}
                onChange={(event) => updateForm(form.clientId, "value", event.target.value)}
                placeholder="e.g. went"
                className={inputClass}
              />
            </label>
            <Button
              variant="outline"
              size="sm"
              onClick={() => removeForm(form.clientId)}
              className="col-start-2 px-3 text-xs hover:border-shu/40 hover:text-shu-dark sm:col-start-auto"
            >
              {t("common.remove", "Remove")}
            </Button>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-sumi-soft">
            {t("admin_word_forms.examples_label", "Example sentences")}{" "}
            <span className="opacity-70">{t("common.optional_paren", "(optional)")}</span>
          </span>
          <button
            type="button"
            onClick={addExample}
            className="text-sm font-medium text-ai-dark transition hover:text-ai"
          >
            {t("admin_word_forms.add_example", "+ Add example")}
          </button>
        </div>

        {examples.map((example, index) => (
          <div
            key={example.clientId}
            className="flex flex-col gap-2 rounded-lg border border-sumi/10 bg-washi p-3"
          >
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-xs text-sumi-soft">
                {t("admin_word_forms.english_sentence", "English sentence")}
                <input
                  name={`examples.${index}.en`}
                  value={example.en}
                  onChange={(event) => updateExample(example.clientId, "en", event.target.value)}
                  placeholder="She goes by bus."
                  className={inputClass}
                />
              </label>
              <label className="flex flex-col gap-1 text-xs text-sumi-soft">
                {t("admin_word_forms.japanese_sentence", "Japanese sentence")}
                <input
                  name={`examples.${index}.ja`}
                  value={example.ja}
                  onChange={(event) => updateExample(example.clientId, "ja", event.target.value)}
                  placeholder="彼女はバスで行きます。"
                  className={inputClass}
                />
              </label>
              <label className="flex flex-col gap-1 text-xs text-sumi-soft">
                <span>
                  {t("admin_word_forms.english_highlight", "Highlight in English sentence")}{" "}
                  <span className="opacity-70">{t("common.optional_paren", "(optional)")}</span>
                </span>
                <input
                  name={`examples.${index}.enHighlight`}
                  value={example.enHighlight}
                  onChange={(event) =>
                    updateExample(example.clientId, "enHighlight", event.target.value)
                  }
                  placeholder="goes"
                  className={inputClass}
                />
              </label>
              <label className="flex flex-col gap-1 text-xs text-sumi-soft">
                <span>
                  {t("admin_word_forms.japanese_highlight", "Highlight in Japanese sentence")}{" "}
                  <span className="opacity-70">{t("common.optional_paren", "(optional)")}</span>
                </span>
                <input
                  name={`examples.${index}.jaHighlight`}
                  value={example.jaHighlight}
                  onChange={(event) =>
                    updateExample(example.clientId, "jaHighlight", event.target.value)
                  }
                  placeholder="行きます"
                  className={inputClass}
                />
              </label>
            </div>
            <label className="flex flex-col gap-1 text-xs text-sumi-soft">
              <span>
                {t("admin_word_forms.example_romanization", "Romanization")}{" "}
                <span className="opacity-70">{t("common.optional_paren", "(optional)")}</span>
              </span>
              <input
                name={`examples.${index}.romanization`}
                value={example.romanization}
                onChange={(event) =>
                  updateExample(example.clientId, "romanization", event.target.value)
                }
                placeholder="ngo5 hai6 lou5 si1."
                className={inputClass}
              />
            </label>
            <div className="flex items-end gap-2">
              <label className="flex flex-1 flex-col gap-1 text-xs text-sumi-soft">
                {t("admin_word_forms.demonstrates_form", "Demonstrates which form?")}
                <select
                  name={`examples.${index}.formClientId`}
                  value={example.formClientId}
                  onChange={(event) =>
                    updateExample(example.clientId, "formClientId", event.target.value)
                  }
                  className={inputClass}
                >
                  <option value="">
                    {t("admin_word_forms.general_example", "General example (no specific form)")}
                  </option>
                  {forms.map((form) => (
                    <option key={form.clientId} value={form.clientId}>
                      {form.labelEn || t("admin_word_forms.untitled_form", "Untitled form")}
                    </option>
                  ))}
                </select>
              </label>
              <Button
                variant="outline"
                size="sm"
                onClick={() => removeExample(example.clientId)}
                className="px-3 text-xs hover:border-shu/40 hover:text-shu-dark"
              >
                {t("common.remove", "Remove")}
              </Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
