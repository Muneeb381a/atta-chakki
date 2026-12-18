import type { Word } from '../i18n';
import type { IconName } from './Icon';

/** The screens in menu order. `tab` ones also sit in the phone's bottom bar. */
export const PAGES: { to: string; word: Word; icon: IconName; tab?: boolean; short?: Word }[] = [
  { to: '/', word: 'dashboard', icon: 'home', tab: true },
  { to: '/bank', word: 'wheatBank', icon: 'bank', tab: true },
  { to: '/customers', word: 'customers', icon: 'people', tab: true },
  { to: '/pisai', word: 'pisai', icon: 'grind', tab: true, short: 'grinding' },
  { to: '/records', word: 'records', icon: 'receipt' },
  { to: '/rates', word: 'rates', icon: 'tag' },
  { to: '/cash', word: 'cashRegister', icon: 'cash' },
  { to: '/reports', word: 'reports', icon: 'chart' },
  { to: '/settings', word: 'settings', icon: 'gear' },
];
