import { useState } from "react";
import { centsToInput, eurosToCents } from "@/domain/shared/money";

type Props = {
  cents: number;
  onChange: (cents: number) => void;
};

/** Campo de importe: escribe «4,90»; solo avisa cuando el texto es un importe válido. */
export function MoneyInput({ cents, onChange }: Props) {
  const [text, setText] = useState(() => centsToInput(cents));
  const [invalid, setInvalid] = useState(false);

  return (
    <input
      inputMode="decimal"
      value={text}
      aria-invalid={invalid}
      onChange={(event) => {
        const next = event.target.value;
        setText(next);
        try {
          onChange(eurosToCents(next));
          setInvalid(false);
        } catch {
          setInvalid(true);
        }
      }}
      onBlur={() => {
        if (!invalid) setText(centsToInput(cents));
      }}
    />
  );
}
