import { useState } from 'react';
import type { Control, FieldPath, FieldValues } from 'react-hook-form';
import { Check, TextField } from '@/ui/fields';

/** A new password with a way to see what was typed. */
export function PasswordField<T extends FieldValues>({ control, name, label }: { control: Control<T, unknown, unknown>; name: FieldPath<T>; label: string }) {
  const [shown, setShown] = useState(false);
  return (
    <div>
      <TextField control={control} name={name} label={label} type={shown ? 'text' : 'password'} autoComplete="new-password" maxLength={128} hint="At least 8 characters, with a letter and a number." />
      <Check label="Show password" checked={shown} onChange={setShown} />
    </div>
  );
}
