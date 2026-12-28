import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState, type ReactNode } from 'react';
import { DEFAULT_SETTINGS, db, saveSettings, today } from '../db';
import { showDate, t, useLang } from '../i18n';
import { createBackup, markBackedUp } from '../lib/backup';
import { motion } from 'motion/react';
import { CURRENCIES, THEMES } from '../types';
import { readImportFile } from '../ui/Import';
import { isDemo } from '../ui/env';
import { revealPage, SPRING } from '../ui/motion';
import { PlaceSheet } from '../ui/stylist';
import { Button, Chip, PageHeader, toast } from '../ui/parts';

declare const __BUILD__: string;

export function Options() {
  useLang();
  const settings = useLiveQuery(() => db.settings.get('app')) ?? DEFAULT_SETTINGS;
  const [placing, setPlacing] = useState(false);
  const [ratio, setRatio] = useState<number>();
  const [file, setFile] = useState<File>();
  const [space, setSpace] = useState<{ mb: number; safe: boolean }>();
  useEffect(() => {
    void (async () => {
      const usage = (await navigator.storage?.estimate?.())?.usage ?? 0;
      setSpace({ mb: Math.round(usage / 1e6), safe: (await navigator.storage?.persisted?.()) ?? false });
    })().catch(() => undefined);
  }, []);

  const make = async () => {
    setRatio(0);
    try {
      setFile(new File([await createBackup(setRatio)], `wardrobe-${today()}.zip`, { type: 'application/zip' }));
    } catch (e) {
      console.warn(e);
      toast(t('backup_failed'));
    }
    setRatio(undefined);
  };
  // Saving is a second tap: iOS opens the share sheet only straight after a tap.
  const save = async () => {
    if (!file) return;
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }); } catch { return; }
    } else {
      const url = URL.createObjectURL(file);
      Object.assign(document.createElement('a'), { href: url, download: file.name }).click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    }
    await markBackedUp();
    setFile(undefined);
  };

  return (
    <main className="mx-auto max-w-xl pb-32">
      <PageHeader title={t('settings')} />
      <Block title={t('language')}>
        <div className="flex gap-2">
          <Chip on={settings.lang === 'en'} lang="en" onClick={() => void saveSettings({ lang: 'en' })}>English</Chip>
          <Chip on={settings.lang === 'he'} lang="he" onClick={() => void saveSettings({ lang: 'he' })}>עברית</Chip>
        </div>
      </Block>
      <Block title={t('theme')}>
        <div className="scroller -mx-5 gap-3 px-5 py-2">
          {THEMES.map((name) => {
            const on = (settings.theme ?? 'studio') === name;
            return (
              <button key={name} type="button" aria-pressed={on} onClick={(e) => { revealPage(() => { document.documentElement.dataset.theme = name; }, { x: e.clientX, y: e.clientY }); void saveSettings({ theme: name }); }} className="relative w-24 shrink-0 text-start">
                <span data-theme={name} className="flex h-28 flex-col justify-between rounded border border-line bg-ground p-2">
                  <span className="h-14 rounded-xs bg-tile" />
                  <span className="flex items-center justify-between"><span className="h-1 w-8 bg-ink" /><span className="size-5 rounded-full bg-wine" /></span>
                </span>
                {on && <motion.span layoutId="theme-ring" transition={SPRING} className="absolute -inset-1 h-30 rounded-md border-2 border-ink" />}
                <span className={`mt-2 block text-center text-sm ${on ? 'font-semibold' : 'text-muted'}`}>{t(`theme_${name}`)}</span>
              </button>
            );
          })}
        </div>
      </Block>
      <Block title={t('currency')}><div className="flex gap-2">{CURRENCIES.map((c) => <Chip key={c} on={settings.currency === c} onClick={() => void saveSettings({ currency: c })}>{c}</Chip>)}</div></Block>
      <Block title={t('weather')}>
        <div className="flex items-center justify-between gap-3">
          <p>{settings.place?.name ?? t('weather_add')}</p>
          <Button kind="quiet" onClick={() => setPlacing(true)}>{t(settings.place ? 'change' : 'add')}</Button>
        </div>
      </Block>
      <Block title={t('ai')}><SmartChat on={!!settings.aiKey} /></Block>
      <Block title={t('backup')}>
        <p className="mb-1 text-muted">{isDemo ? t('demo_backup') : t('backup_body')}</p>
        {!isDemo && (
          <>
            <p className="mb-4">{settings.lastBackupAt ? t('backup_last', { d: showDate(new Date(settings.lastBackupAt)) }) : t('backup_never')}</p>
            {file ? <Button className="w-full" onClick={() => void save()}>{t('backup_save')}</Button>
              : <Button className="w-full" disabled={ratio !== undefined} onClick={() => void make()}>{ratio === undefined ? t('backup_make') : t('backup_working', { n: Math.round(ratio * 100) })}</Button>}
          </>
        )}
      </Block>
      <Block title={t('restore')}>
        <p className="mb-4 text-muted">{t('restore_body')}</p>
        <label className="flex min-h-12 items-center justify-center rounded border border-line bg-card font-semibold has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-wine">
          {t('import_file')}
          <input id="restore" type="file" accept=".zip,application/zip" className="sr-only" onChange={(e) => { void readImportFile(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
      </Block>
      {space && <Block title={t('storage')}><p>{t('used', { n: space.mb })}</p><p className="text-muted">{t(space.safe ? 'protected' : 'not_protected')}</p></Block>}
      <p className="px-5 pt-8 text-sm text-muted">{t('credits')}</p>
      <p className="px-5 pt-2 text-sm text-muted">{t('version', { d: new Date(__BUILD__).toLocaleString(settings.lang === 'he' ? 'he-IL' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' }) })}</p>
      {placing && <PlaceSheet onClose={() => setPlacing(false)} />}
    </main>
  );
}

/** Takes the key once and never shows it again. */
function SmartChat({ on }: { on: boolean }) {
  const [key, setKey] = useState('');
  const [wrong, setWrong] = useState(false);
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^sk-ant-[\w-]{20,}$/.test(key.trim())) return setWrong(true);
    void saveSettings({ aiKey: key.trim() });
    setKey('');
  };
  return (
    <>
      <p className="mb-3 text-muted">{t('ai_body')}</p>
      {on ? <div className="flex items-center justify-between gap-3"><p>{t('ai_on')}</p><Button kind="quiet" onClick={() => void saveSettings({ aiKey: undefined })}>{t('ai_remove')}</Button></div> : (
        <form onSubmit={save}>
          <div className="flex gap-2">
            <input id="ai-key" type="password" dir="ltr" autoComplete="off" aria-label={t('ai_key')} placeholder="sk-ant-…" className="field min-w-0 flex-1" value={key} onChange={(e) => { setKey(e.target.value); setWrong(false); }} />
            <Button type="submit" disabled={!key.trim()}>{t('save')}</Button>
          </div>
          {wrong && <p role="alert" className="pt-2 text-alert">{t('ai_wrong')}</p>}
          <a href="https://platform.claude.com/settings/keys" target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center underline underline-offset-4">{t('ai_get')}</a>
        </form>
      )}
    </>
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return <section className="px-5 pt-8"><h2 className="mb-2 text-lg font-semibold">{title}</h2>{children}</section>;
}
