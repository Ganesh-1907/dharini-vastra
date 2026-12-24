import { useId } from 'react';
import { setTheme, useTheme, type ThemeChoice } from '@/lib/theme';

const CHOICES: [ThemeChoice, string][] = [['light', 'Light'], ['dark', 'Dark'], ['system', 'System']];

export function ThemePicker() {
  const theme = useTheme();
  const name = useId();
  return (
    <fieldset>
      <legend className="px-2.5 pb-1 text-xs text-muted">Theme</legend>
      <div className="flex rounded-md border border-edge p-0.5">
        {CHOICES.map(([value, label]) => (
          <label key={value} className="grid min-h-11 flex-1 place-items-center rounded has-checked:bg-primary has-checked:font-bold has-checked:text-on-primary has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus md:min-h-8">
            <input type="radio" name={name} className="sr-only" checked={theme === value} onChange={() => setTheme(value)} />{label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
