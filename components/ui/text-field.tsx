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
}: TextFieldProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={name}
        className="text-sm font-medium text-sumi-soft"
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
        className="rounded-lg border border-sumi/15 bg-washi px-4 py-2.5 text-sumi placeholder:text-sumi-soft/50 outline-none transition focus:border-ai focus:ring-2 focus:ring-ai-soft"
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
