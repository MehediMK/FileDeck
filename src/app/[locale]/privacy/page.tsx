import type { Metadata } from 'next';
import { LegalPage } from '@/components/legal-page';
import { contentMetadata } from '@/lib/seo';
import type { LocalePageProps } from '@/types/page';

const sections = [
  'summary',
  'files',
  'ai',
  'contact',
  'storage',
  'logs',
  'analytics',
  'sharing',
  'children',
  'rights',
  'changes',
] as const;

export async function generateMetadata({ params }: LocalePageProps): Promise<Metadata> {
  const { locale } = await params;
  return contentMetadata(locale, '/privacy', 'privacy');
}

export default function PrivacyPage() {
  return <LegalPage namespace="Privacy" sections={sections} />;
}
