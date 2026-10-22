import type { Metadata } from 'next';
import { LegalPage } from '@/components/legal-page';
import { contentMetadata } from '@/lib/seo';
import type { LocalePageProps } from '@/types/page';

const sections = ['none', 'local', 'third', 'control', 'changes'] as const;

export async function generateMetadata({ params }: LocalePageProps): Promise<Metadata> {
  const { locale } = await params;
  return contentMetadata(locale, '/cookies', 'cookies');
}

export default function CookiesPage() {
  return <LegalPage namespace="Cookies" sections={sections} />;
}
