import { Settings } from 'lucide-react';
import { t } from '../i18n';
import { go } from '../nav';
import { IconButton } from './parts';

/** In the same corner of every main screen. */
export const SettingsButton = () => <IconButton label={t('settings')} onClick={() => go('options')}><Settings size={22} /></IconButton>;
