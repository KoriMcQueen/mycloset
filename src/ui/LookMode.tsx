import { create } from 'zustand';
import { saveSettings } from '../db';
import { t, useLang } from '../i18n';

/** Whether outfits show on the 3D figure. The app fills it from the saved settings. */
export const useFigureMode = create<{ on: boolean }>(() => ({ on: false }));

/** Switches every outfit between the flat view and the figure. */
export function LookMode() {
  useLang();
  const { on } = useFigureMode();
  const pick = (figure: boolean) => { useFigureMode.setState({ on: figure }); void saveSettings({ figure }); };
  return (
    <div role="group" aria-label={t('show_as')} className="flex shrink-0 rounded-full border border-line bg-card p-0.5 text-sm text-ink">
      {([false, true] as const).map((figure) => (
        <button key={String(figure)} type="button" aria-pressed={on === figure} onClick={() => pick(figure)}
          className={`min-h-10 rounded-full px-3.5 transition-colors ${on === figure ? 'bg-ink font-semibold text-on-ink' : 'text-muted'}`}>{t(figure ? 'mode_3d' : 'mode_flat')}</button>
      ))}
    </div>
  );
}
