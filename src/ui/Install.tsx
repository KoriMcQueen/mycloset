import { Plus, Share, SquarePlus } from 'lucide-react';
import { useEffect } from 'react';
import { setLang, t, useLang } from '../i18n';

/** Shown in Safari on an iPhone, where the closet would be separate from the installed app's. */
export function Install({ onSkip }: { onSkip: () => void }) {
  const lang = useLang();
  useEffect(() => { if (/^(he|iw)/.test(navigator.language)) setLang('he'); }, []);
  const steps = [[Share, t('install_1')], [SquarePlus, t('install_2')], [Plus, t('install_3')]] as const;
  return (
    <main className="flex min-h-dvh flex-col bg-wine px-6 pb-[max(20px,env(safe-area-inset-bottom))] pt-[max(48px,env(safe-area-inset-top))] text-on-wine">
      <button type="button" onClick={() => setLang(lang === 'he' ? 'en' : 'he')} className="min-h-11 self-end px-2 underline underline-offset-4">{lang === 'he' ? 'English' : 'עברית'}</button>
      <img src="./icon-192.png" alt="" className="mt-4 size-24 rounded-[22%] border border-on-wine/25" />
      <h1 className="mt-6 max-w-xs font-display text-4xl leading-tight">{t('install_title')}</h1>
      <p className="mt-3 max-w-sm text-on-wine/85">{t('install_body')}</p>
      <ol className="mt-8 space-y-5">
        {steps.map(([Icon, text], n) => (
          <li key={text} className="flex items-center gap-4">
            <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-on-wine text-wine">{n === 2 ? <img src="./icon-192.png" alt="" className="size-12 rounded-xl" /> : <Icon size={23} />}</span>{text}
          </li>
        ))}
      </ol>
      <p className="mt-auto pt-8 text-sm text-on-wine/85">{t('install_why')}</p>
      <button type="button" onClick={onSkip} className="mt-2 min-h-11 self-start underline underline-offset-4">{t('install_skip')}</button>
    </main>
  );
}
