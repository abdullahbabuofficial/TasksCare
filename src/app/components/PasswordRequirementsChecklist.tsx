import { CheckCircle2, Circle } from "lucide-react";
import { cn } from "@/lib/utils";

export const PASSWORD_MIN_LENGTH = 8;

interface PasswordRequirementsChecklistProps {
  password: string;
  id?: string;
  showStrength?: boolean;
  className?: string;
}

function getPasswordStrengthScore(password: string): number {
  let score = 0;
  if (password.length >= PASSWORD_MIN_LENGTH) score += 1;
  if (/[a-z]/.test(password)) score += 1;
  if (/[A-Z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;
  return score;
}

/**
 * Always-visible, accessible 2×2 password requirements checklist (WCAG 1.4.1
 * compliant with non-color status icons and screen-reader prefixes) plus an
 * optional zero-layout-shift strength meter.
 */
export function PasswordRequirementsChecklist({
  password,
  id,
  showStrength = false,
  className,
}: PasswordRequirementsChecklistProps) {
  const rules = [
    { ok: password.length >= PASSWORD_MIN_LENGTH, label: "8+ characters" },
    { ok: /[A-Z]/.test(password), label: "Uppercase letter" },
    { ok: /[a-z]/.test(password), label: "Lowercase letter" },
    { ok: /\d/.test(password), label: "Number" },
  ];

  const hasValue = password.length > 0;
  const score = hasValue ? getPasswordStrengthScore(password) : 0;
  const strengthLabel = !hasValue
    ? "Not set"
    : score <= 2
      ? "Weak"
      : score <= 3
        ? "Medium"
        : "Strong";
  const strengthTextClass = !hasValue
    ? "text-muted-foreground"
    : score <= 2
      ? "text-destructive-text"
      : score <= 3
        ? "text-warning-text"
        : "text-success-text";
  const strengthBarClass =
    score <= 2 ? "bg-destructive" : score <= 3 ? "bg-warning" : "bg-success";

  return (
    <div
      id={id}
      className={cn(
        "mt-2.5 rounded-xl border border-border/60 bg-muted/30 p-3",
        className,
      )}
    >
      {showStrength && (
        <div className="mb-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-muted-foreground">Password strength</span>
            <span aria-live="polite" className={cn("font-semibold", strengthTextClass)}>
              {strengthLabel}
            </span>
          </div>
          <div className="mt-1.5 flex gap-1" aria-hidden="true">
            {[0, 1, 2, 3, 4].map((index) => (
              <div
                key={index}
                className={cn(
                  "h-1 flex-1 rounded-full transition-colors",
                  index < score ? strengthBarClass : "bg-muted",
                )}
              />
            ))}
          </div>
        </div>
      )}

      <ul className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
        {rules.map((rule) => (
          <li
            key={rule.label}
            className={cn(
              "flex items-center gap-1.5 transition-colors",
              rule.ok ? "font-medium text-success-text" : "text-muted-foreground",
            )}
          >
            {rule.ok ? (
              <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <Circle className="size-3.5 shrink-0 opacity-50" aria-hidden="true" />
            )}
            <span className="sr-only">
              {rule.ok ? "Requirement met: " : "Requirement not met: "}
            </span>
            <span>{rule.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
