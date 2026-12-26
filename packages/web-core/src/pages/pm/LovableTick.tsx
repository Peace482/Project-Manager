/** The one switch that lets a message spend Lovable credits. */
export function LovableTick({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-half text-sm text-high">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      Let this message make pictures with Lovable (spends credits)
    </label>
  );
}
