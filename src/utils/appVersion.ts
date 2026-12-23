import versionData from '../../version.json';
import type { AppLanguage } from '../context/LanguageContext';
import { formatDigits } from './yearUtils';

declare const __APP_VERSION__: string | undefined;

const fallbackVersion = `${versionData.major}.${versionData.minor}.${versionData.patch}`;

export const APP_VERSION: string =
  typeof __APP_VERSION__ === 'string' && __APP_VERSION__.trim()
    ? __APP_VERSION__
    : fallbackVersion;

export function getFormattedAppVersion(_lang: AppLanguage = 'en'): string {
  return formatDigits(APP_VERSION, 'en');
}
