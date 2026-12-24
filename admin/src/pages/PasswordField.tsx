import type { Control, FieldPath, FieldValues } from 'react-hook-form';
import { TextField } from '@/ui/fields';

/** A new password, with the rules it has to follow. */
export function PasswordField<T extends FieldValues>({ control, name, label }: { control: Control<T, unknown, unknown>; name: FieldPath<T>; label: string }) {
  return <TextField control={control} name={name} label={label} type="password" autoComplete="new-password" maxLength={128} placeholder="Type a new password" hint="At least 8 characters, with a letter and a number." />;
}
