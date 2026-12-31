import { create } from 'zustand';
import { saveSettings } from '../db';
import { t, useLang } from '../i18n';

/** Whether outfits show on the 3D figure. The app fills it from the saved settings. */
export const useFigureMode = create<{ on: boolean }>(() => ({ on: false }));

const NAMES = { flat: 'mode_flat', figure: 'mode_3d', inspo: 'inspo' } as const;

/** Switches every outfit between the flat view and the figure. The outfits page also has the pictures there. */
export function LookMode({ inspo, onInspo }: { inspo?: boolean; onInspo?: (on: boolean) => void }) {
  useLang();
  const { on } = useFigureMode();
  const now = inspo ? 'inspo' : on ? 'figure' : 'flat';
  const pick = (to: keyof typeof NAMES) => {
    onInspo?.(to === 'inspo');
    if (to === 'inspo') return;
    useFigureMode.setState({ on: to === 'figure' });
    void saveSettings({ figure: to === 'figure' });
  };
  return (
    <div role="group" aria-label={t('show_as')} className="flex shrink-0 rounded-full border border-line bg-card p-0.5 text-sm text-ink">
      {(onInspo ? ['flat', 'figure', 'inspo'] as const : ['flat', 'figure'] as const).map((m) => (
        <button key={m} type="button" aria-pressed={now === m} onClick={() => pick(m)}
          className={`min-h-10 rounded-full px-3.5 transition-colors ${now === m ? 'bg-ink font-semibold text-on-ink' : 'text-muted'}`}>{t(NAMES[m])}</button>
      ))}
    </div>
  );
}
