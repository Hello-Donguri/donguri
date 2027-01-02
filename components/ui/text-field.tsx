import { cn } from "@/lib/utils";
import { Text } from "@/components/ui/text";

type TextFieldProps = {
  label: string;
  name: string;
  type?: string;
  placeholder?: string;
  autoComplete?: string;
  required?: boolean;
  defaultValue?: string;
  hint?: string;
  errors?: string[];
  // Tighter, for forms that need to fit a phone screen (the sign-up
  // steps). The input's text stays 16px so iOS doesn't zoom in on it.
  compact?: boolean;
};

export function TextField({
  label,
  name,
  type = "text",
  placeholder,
  autoComplete,
  required = true,
  defaultValue,
  hint,
  errors,
  compact = false,
}: TextFieldProps) {
  return (
    <div className={cn("flex min-w-0 flex-col", compact ? "gap-1" : "gap-1.5")}>
      <label
        htmlFor={name}
        className={cn("font-medium text-sumi-soft", compact ? "text-xs" : "text-sm")}
      >
        {label}
      </label>
      <input
        id={name}
        name={name}
        type={type}
        placeholder={placeholder}
        autoComplete={autoComplete}
        required={required}
        defaultValue={defaultValue}
        aria-invalid={errors && errors.length > 0}
        className={cn(
          "w-full min-w-0 rounded-lg border border-sumi/15 bg-washi text-sumi placeholder:text-sumi-soft/50 outline-none transition focus:border-ai focus:ring-2 focus:ring-ai-soft",
          compact ? "px-3 py-2" : "px-4 py-2.5",
        )}
      />
      {hint && <Text variant="caption">{hint}</Text>}
      {errors?.map((error) => (
        <Text variant="small" tone="danger" key={error}>
          {error}
        </Text>
      ))}
    </div>
  );
}
