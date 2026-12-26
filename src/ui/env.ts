export const isDemo = import.meta.env.MODE === 'demo';
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const installed = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
/** iOS keeps separate data for Safari and for the installed app. */
export const mustInstallFirst = isIOS && !installed && !isDemo;
