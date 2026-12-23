import { useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Sparkles } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";
import { Tabs, TabsList, TabsTrigger } from "./ui/tabs";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Textarea } from "./ui/textarea";
import { Badge } from "./ui/badge";
import { Icon3D } from "./ui/icon-3d";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import {
  applyTemplate,
  CATEGORY_LABELS,
  TASK_TEMPLATES,
  type TaskTemplate,
  type TaskTemplateCategory,
  type TemplateApplyResult,
} from "@/lib/taskTemplates";
import { cn } from "@/lib/utils";

interface TaskTemplatePickerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called with a fully populated draft when the agent confirms. */
  onApply: (draft: TemplateApplyResult) => void;
}

const CATEGORY_ORDER: TaskTemplateCategory[] = [
  "search",
  "web",
  "video",
  "social",
  "app",
  "review",
  "data",
];

/**
 * Two-step picker:
 *  1. Choose a template card from one of the category tabs.
 *  2. Fill in the template's variables (`{keyword}`, `{target_url}`, etc.).
 * Confirm hands the populated draft back to `CreateTask` which fills its
 * existing form fields. Workers and admins are unaware that templates exist —
 * the resulting task is a regular DB row with the variables already expanded
 * into the title / description / requirements.
 */
export function TaskTemplatePicker({ open, onOpenChange, onApply }: TaskTemplatePickerProps) {
  const [activeCategory, setActiveCategory] = useState<TaskTemplateCategory>("search");
  const [selected, setSelected] = useState<TaskTemplate | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});

  const reset = () => {
    setSelected(null);
    setValues({});
    setActiveCategory("search");
  };

  const handleClose = (next: boolean) => {
    if (!next) reset();
    onOpenChange(next);
  };

  const visibleTemplates = useMemo(
    () => TASK_TEMPLATES.filter((t) => t.category === activeCategory),
    [activeCategory],
  );

  const pick = (tpl: TaskTemplate) => {
    setSelected(tpl);
    const initial: Record<string, string> = {};
    for (const v of tpl.variables) initial[v.key] = v.defaultValue ?? "";
    setValues(initial);
  };

  const allRequiredFilled =
    selected &&
    selected.variables.every((v) => !v.required || (values[v.key] ?? "").trim().length > 0);

  const handleConfirm = () => {
    if (!selected || !allRequiredFilled) return;
    onApply(applyTemplate(selected, values));
    handleClose(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-3xl">
        {selected ? (
          <TemplateForm
            template={selected}
            values={values}
            onValueChange={(k, v) => setValues((prev) => ({ ...prev, [k]: v }))}
            onBack={() => {
              setSelected(null);
              setValues({});
            }}
            onConfirm={handleConfirm}
            canConfirm={Boolean(allRequiredFilled)}
          />
        ) : (
          <TemplateGallery
            activeCategory={activeCategory}
            onCategoryChange={setActiveCategory}
            templates={visibleTemplates}
            onPick={pick}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function TemplateGallery({
  activeCategory,
  onCategoryChange,
  templates,
  onPick,
}: {
  activeCategory: TaskTemplateCategory;
  onCategoryChange: (c: TaskTemplateCategory) => void;
  templates: TaskTemplate[];
  onPick: (tpl: TaskTemplate) => void;
}) {
  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <Sparkles className="size-5 text-primary" />
          Pick a campaign template
        </DialogTitle>
        <DialogDescription>
          Each template ships with a structured set of requirements that workers must follow,
          plus suggested reward, difficulty and duration. You only fill in the variables
          (keyword, URL, minutes, etc.).
        </DialogDescription>
      </DialogHeader>

      <Tabs
        value={activeCategory}
        onValueChange={(v) => onCategoryChange(v as TaskTemplateCategory)}
        className="mt-4 min-w-0"
      >
        <TabsList
          variant="scrollable"
          className="h-auto w-full flex-nowrap justify-start gap-1 overflow-x-auto rounded-lg bg-muted/50 p-1"
        >
          {CATEGORY_ORDER.map((cat) => (
            <TabsTrigger
              key={cat}
              value={cat}
              className="flex-none shrink-0 px-3 text-xs sm:text-sm"
            >
              {CATEGORY_LABELS[cat]}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {templates.map((tpl) => {
          const Icon = tpl.icon;
          return (
            <button
              key={tpl.id}
              type="button"
              onClick={() => onPick(tpl)}
              className={cn(
                "group flex flex-col gap-3 rounded-xl border border-border/60 p-4 text-left transition-all",
                "hover:-translate-y-0.5 hover:border-primary/40 hover:bg-primary/[0.03] hover:shadow-sm",
              )}
            >
              <div className="flex items-start gap-3">
                <Icon3D
                  icon={Icon}
                  variant="primary"
                  size="md"
                  interactive
                  className="size-10 rounded-xl"
                  iconClassName="size-5"
                />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold leading-snug">{tpl.label}</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    {tpl.tagline}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <Badge variant="outline" className="text-[11px] capitalize">
                  ${tpl.suggestedReward.toFixed(2)} / submission
                </Badge>
                <Badge variant="outline" className="text-[11px] capitalize">
                  {tpl.suggestedDifficulty}
                </Badge>
                <Badge variant="outline" className="text-[11px]">
                  {tpl.suggestedDurationDays}d
                </Badge>
                <Badge variant="outline" className="text-[11px]">
                  {tpl.requirementsTemplate.length} steps
                </Badge>
              </div>
            </button>
          );
        })}
        {templates.length === 0 && (
          <p className="col-span-full py-12 text-center text-sm text-muted-foreground">
            No templates in this category yet.
          </p>
        )}
      </div>
    </>
  );
}

function TemplateForm({
  template,
  values,
  onValueChange,
  onBack,
  onConfirm,
  canConfirm,
}: {
  template: TaskTemplate;
  values: Record<string, string>;
  onValueChange: (key: string, value: string) => void;
  onBack: () => void;
  onConfirm: () => void;
  canConfirm: boolean;
}) {
  const Icon = template.icon;
  return (
    <>
      <DialogHeader>
        <button
          type="button"
          onClick={onBack}
          className="mb-1 -ml-1 inline-flex w-fit touch-manipulation items-center gap-1.5 rounded-md px-1 py-1 text-xs font-medium text-muted-foreground hover:text-foreground [@media(pointer:coarse)]:min-h-11"
        >
          <ArrowLeft className="size-3.5" />
          Back to templates
        </button>
        <DialogTitle className="flex items-center gap-2.5">
          <Icon3D
            icon={Icon}
            variant="primary"
            size="md"
            iconClassName="size-5"
          />
          {template.label}
        </DialogTitle>
        <DialogDescription>{template.tagline}</DialogDescription>
      </DialogHeader>

      <div className="mt-2 space-y-4">
        {template.variables.map((v) => (
          <div key={v.key}>
            <Label htmlFor={`tpl-${v.key}`} className="text-sm font-medium">
              {v.label}
              {v.required && <span className="ml-1 text-destructive">*</span>}
            </Label>

            {v.type === "textarea" ? (
              <Textarea
                id={`tpl-${v.key}`}
                rows={3}
                placeholder={v.placeholder}
                value={values[v.key] ?? ""}
                onChange={(e) => onValueChange(v.key, e.target.value)}
                className="mt-2"
              />
            ) : v.type === "select" ? (
              <Select
                value={values[v.key] ?? ""}
                onValueChange={(val) => onValueChange(v.key, val)}
              >
                <SelectTrigger id={`tpl-${v.key}`} className="mt-2">
                  <SelectValue placeholder={v.placeholder ?? "Select…"} />
                </SelectTrigger>
                <SelectContent>
                  {(v.options ?? []).map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <Input
                id={`tpl-${v.key}`}
                type={v.type === "number" ? "number" : v.type === "url" ? "url" : "text"}
                inputMode={v.type === "number" ? "numeric" : undefined}
                min={v.min}
                max={v.max}
                placeholder={v.placeholder}
                value={values[v.key] ?? ""}
                onChange={(e) => onValueChange(v.key, e.target.value)}
                className="mt-2"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
              />
            )}

            {v.hint && (
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{v.hint}</p>
            )}
          </div>
        ))}
      </div>

      {/* Live preview */}
      <div className="mt-4 rounded-xl border border-dashed border-border/60 bg-muted/30 p-4">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Preview
        </p>
        <p className="mt-2 text-sm font-semibold">
          {applyTemplate(template, values).title}
        </p>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          {applyTemplate(template, values).description}
        </p>
        <ul className="mt-3 space-y-1 text-xs leading-relaxed text-muted-foreground">
          {applyTemplate(template, values).requirements.slice(0, 4).map((r, i) => (
            <li key={i} className="flex gap-2">
              <span className="shrink-0 font-semibold tabular-nums text-primary">
                {(i + 1).toString().padStart(2, "0")}.
              </span>
              <span>{r}</span>
            </li>
          ))}
          {applyTemplate(template, values).requirements.length > 4 && (
            <li className="text-muted-foreground/70">
              + {applyTemplate(template, values).requirements.length - 4} more steps…
            </li>
          )}
        </ul>
      </div>

      <DialogFooter className="mt-2 gap-2">
        <Button variant="outline" onClick={onBack}>
          Back
        </Button>
        <Button onClick={onConfirm} disabled={!canConfirm} className="gap-1.5">
          Use this template
          <ArrowRight className="size-3.5" />
        </Button>
      </DialogFooter>
    </>
  );
}
