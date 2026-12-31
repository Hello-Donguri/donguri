import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";

type SelectFieldProps = {
  label: string;
  name: string;
  options: { value: string; label: string }[];
  required?: boolean;
  defaultValue?: string;
  placeholder?: string;
  errors?: string[];
  // A disabled select isn't submitted, so its field reads as empty.
  disabled?: boolean;
  hint?: string;
  // Tighter, like TextField's — for the sign-up steps. The text stays 16px
  // so iOS doesn't zoom in on it.
  compact?: boolean;
  // Restyle the label or the select to match the form around it (the
  // sign-up steps' bold questions and sticker chips).
  labelClassName?: string;
  selectClassName?: string;
};

export function SelectField({
  label,
  name,
  options,
  required = true,
  defaultValue = "",
  placeholder = "Select…",
  errors,
  disabled = false,
  hint,
  compact = false,
  labelClassName,
  selectClassName,
}: SelectFieldProps) {
  return (
    <div className={cn("flex min-w-0 flex-col", compact ? "gap-1" : "gap-1.5")}>
      <label htmlFor={name} className={cn("font-medium text-sumi-soft", compact ? "text-xs" : "text-sm", labelClassName)}>
        {label}
      </label>
      <select
        id={name}
        name={name}
        required={required}
        aria-invalid={errors && errors.length > 0}
        defaultValue={defaultValue}
        disabled={disabled}
        className={cn(
          "w-full min-w-0 rounded-lg border border-sumi/15 bg-washi text-sumi outline-none transition focus:border-ai focus:ring-2 focus:ring-ai-soft disabled:cursor-not-allowed disabled:opacity-60",
          compact ? "px-3 py-2" : "px-4 py-2.5",
          selectClassName,
        )}
      >
        <option value="" disabled={required}>
          {placeholder}
        </option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {hint && <Text variant="caption">{hint}</Text>}
      {errors?.map((error) => (
        <Text variant="small" tone="danger" key={error}>
          {error}
        </Text>
      ))}
    </div>
  );
}
