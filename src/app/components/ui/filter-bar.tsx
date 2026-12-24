import * as React from "react";
import { Search, X } from "lucide-react";

import { Input } from "./input";
import { cn } from "./utils";

export interface SearchInputProps
  extends Omit<
    React.ComponentPropsWithoutRef<typeof Input>,
    "type" | "value" | "onChange" | "aria-label" | "size"
  > {
  value: string;
  onValueChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  size?: "default" | "lg";
  className?: string;
  inputClassName?: string;
}

const SearchInput = React.forwardRef<HTMLInputElement, SearchInputProps>(
  (
    {
      value,
      onValueChange,
      placeholder = "Search...",
      ariaLabel,
      size = "default",
      className,
      inputClassName,
      onKeyDown,
      disabled,
      ...props
    },
    ref,
  ) => {
    const innerRef = React.useRef<HTMLInputElement | null>(null);
    const hasValue = value.length > 0;

    const setRefs = React.useCallback(
      (node: HTMLInputElement | null) => {
        innerRef.current = node;
        if (typeof ref === "function") {
          ref(node);
        } else if (ref) {
          ref.current = node;
        }
      },
      [ref],
    );

    const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
      onKeyDown?.(event);
      if (event.defaultPrevented) {
        return;
      }
      if (event.key === "Escape" && hasValue) {
        event.preventDefault();
        event.stopPropagation();
        onValueChange("");
      }
    };

    const handleClear = () => {
      onValueChange("");
      innerRef.current?.focus();
    };

    return (
      <div className={cn("relative min-w-0 flex-1", className)}>
        <Search
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          strokeWidth={2}
          aria-hidden="true"
        />
        <Input
          ref={setRefs}
          type="search"
          value={value}
          disabled={disabled}
          onChange={(event) => onValueChange(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          aria-label={ariaLabel ?? placeholder}
          className={cn(
            size === "lg" ? "h-11" : "h-9 [@media(pointer:coarse)]:min-h-11",
            "pl-9 [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden",
            hasValue &&
              !disabled &&
              (size === "lg" ? "pr-11" : "pr-9 [@media(pointer:coarse)]:pr-11"),
            inputClassName,
          )}
          {...props}
        />
        {hasValue && !disabled && (
          <button
            type="button"
            onClick={handleClear}
            aria-label="Clear search"
            className={cn(
              "absolute inset-y-0 right-0 flex cursor-pointer touch-manipulation items-center justify-center rounded-r-lg text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
              size === "lg" ? "w-11" : "w-9 [@media(pointer:coarse)]:w-11",
            )}
          >
            <X className="size-3.5" strokeWidth={2} aria-hidden="true" />
          </button>
        )}
      </div>
    );
  },
);

SearchInput.displayName = "SearchInput";

export type FilterBarProps = React.HTMLAttributes<HTMLDivElement>;

function FilterBar({ className, children, ...rest }: FilterBarProps) {
  return (
    <div
      className={cn("flex flex-col gap-2 sm:flex-row sm:items-center", className)}
      {...rest}
    >
      {children}
    </div>
  );
}

export { SearchInput, FilterBar };
