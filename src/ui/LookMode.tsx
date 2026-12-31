import { create } from 'zustand';
import { saveSettings } from '../db';
import { t, useLang } from '../i18n';

/** Whether outfits show on the 3D figure. The app fills it from the saved settings. */
export const useFigureMode = create<{ on: boolean }>(() => ({ on: false }));

/** One small button that switches every outfit between the flat view and the figure. */
export function LookMode() {
  useLang();
  const { on } = useFigureMode();
  return (
    <button type="button" aria-label={t('mode_3d')} aria-pressed={on} onClick={() => { useFigureMode.setState({ on: !on }); void saveSettings({ figure: !on }); }}
      className="press grid size-11 shrink-0 place-items-center">
      <span className={`grid h-8 w-10 place-items-center rounded-full border text-sm transition-colors ${on ? 'border-ink bg-ink font-semibold text-on-ink' : 'border-line text-muted'}`}>3D</span>
    </button>
  );
}
