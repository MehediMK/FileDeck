import type { Metadata } from 'next';
import { LegalPage } from '@/components/legal-page';
import { contentMetadata } from '@/lib/seo';
import type { LocalePageProps } from '@/types/page';

const sections = [
  'acceptance',
  'service',
  'warranty',
  'use',
  'files',
  'ai',
  'liability',
  'changes',
  'law',
  'contact',
] as const;

export async function generateMetadata({ params }: LocalePageProps): Promise<Metadata> {
  const { locale } = await params;
  return contentMetadata(locale, '/terms', 'terms');
}

export default function TermsPage() {
  return <LegalPage namespace="Terms" sections={sections} />;
}
