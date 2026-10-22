export type AppLocale = 'en' | 'bn';

export function toAppLocale(value: string): AppLocale {
  return value === 'bn' ? 'bn' : 'en';
}
