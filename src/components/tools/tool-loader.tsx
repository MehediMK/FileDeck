'use client';

import dynamic from 'next/dynamic';
import type { ToolComponentKey } from '@/tools/registry';
import { ToolLoading } from './tool-loading';

const loading = () => <ToolLoading />;

const WordCountTool = dynamic(
  () => import('./word-count-tool').then((module) => module.WordCountTool),
  { ssr: false, loading },
);

const loadPdfTools = () => import('./pdf/pdf-tools');
const loadImageTools = () => import('./image/image-tools');

const MergePdfTool = dynamic(() => loadPdfTools().then((module) => module.MergePdfTool), {
  ssr: false,
  loading,
});
const SplitPdfTool = dynamic(() => loadPdfTools().then((module) => module.SplitPdfTool), {
  ssr: false,
  loading,
});
const RemovePagesPdfTool = dynamic(
  () => loadPdfTools().then((module) => module.RemovePagesPdfTool),
  { ssr: false, loading },
);
const ExtractPagesPdfTool = dynamic(
  () => loadPdfTools().then((module) => module.ExtractPagesPdfTool),
  { ssr: false, loading },
);
const OrganisePdfTool = dynamic(() => loadPdfTools().then((module) => module.OrganisePdfTool), {
  ssr: false,
  loading,
});
const RotatePdfTool = dynamic(() => loadPdfTools().then((module) => module.RotatePdfTool), {
  ssr: false,
  loading,
});
const PageNumbersPdfTool = dynamic(
  () => loadPdfTools().then((module) => module.PageNumbersPdfTool),
  { ssr: false, loading },
);
const WatermarkPdfTool = dynamic(() => loadPdfTools().then((module) => module.WatermarkPdfTool), {
  ssr: false,
  loading,
});
const ProtectPdfTool = dynamic(() => loadPdfTools().then((module) => module.ProtectPdfTool), {
  ssr: false,
  loading,
});
const UnlockPdfTool = dynamic(() => loadPdfTools().then((module) => module.UnlockPdfTool), {
  ssr: false,
  loading,
});
const MetadataPdfTool = dynamic(() => loadPdfTools().then((module) => module.MetadataPdfTool), {
  ssr: false,
  loading,
});
const CompressPdfTool = dynamic(
  () => import('./pdf/compress-pdf-tool').then((module) => module.CompressPdfTool),
  { ssr: false, loading },
);
const JpgToPdfTool = dynamic(
  () => import('./pdf/jpg-to-pdf-tool').then((module) => module.JpgToPdfTool),
  { ssr: false, loading },
);
const PdfToJpgTool = dynamic(
  () => import('./pdf/pdf-to-images-tool').then((module) => module.PdfToJpgTool),
  { ssr: false, loading },
);
const PdfToPngTool = dynamic(
  () => import('./pdf/pdf-to-images-tool').then((module) => module.PdfToPngTool),
  { ssr: false, loading },
);
const PdfToTextTool = dynamic(
  () => import('./pdf/pdf-to-text-tool').then((module) => module.PdfToTextTool),
  { ssr: false, loading },
);

const ResizeImageTool = dynamic(() => loadImageTools().then((module) => module.ResizeImageTool), {
  ssr: false,
  loading,
});
const CompressImageTool = dynamic(
  () => loadImageTools().then((module) => module.CompressImageTool),
  { ssr: false, loading },
);
const CropImageTool = dynamic(() => loadImageTools().then((module) => module.CropImageTool), {
  ssr: false,
  loading,
});
const ConvertImageTool = dynamic(() => loadImageTools().then((module) => module.ConvertImageTool), {
  ssr: false,
  loading,
});
const RotateImageTool = dynamic(() => loadImageTools().then((module) => module.RotateImageTool), {
  ssr: false,
  loading,
});

/** Maps serializable registry keys to lazy client bundles. */
export function ToolLoader({ componentKey }: { componentKey: ToolComponentKey }) {
  switch (componentKey) {
    case 'word-count':
      return <WordCountTool />;
    case 'merge':
      return <MergePdfTool />;
    case 'split':
      return <SplitPdfTool />;
    case 'remove-pages':
      return <RemovePagesPdfTool />;
    case 'extract-pages':
      return <ExtractPagesPdfTool />;
    case 'organise':
      return <OrganisePdfTool />;
    case 'compress':
      return <CompressPdfTool />;
    case 'rotate':
      return <RotatePdfTool />;
    case 'page-numbers':
      return <PageNumbersPdfTool />;
    case 'watermark':
      return <WatermarkPdfTool />;
    case 'protect':
      return <ProtectPdfTool />;
    case 'unlock':
      return <UnlockPdfTool />;
    case 'jpg-to-pdf':
      return <JpgToPdfTool />;
    case 'pdf-to-jpg':
      return <PdfToJpgTool />;
    case 'pdf-to-png':
      return <PdfToPngTool />;
    case 'pdf-to-text':
      return <PdfToTextTool />;
    case 'metadata':
      return <MetadataPdfTool />;
    case 'resize-image':
      return <ResizeImageTool />;
    case 'compress-image':
      return <CompressImageTool />;
    case 'crop-image':
      return <CropImageTool />;
    case 'convert-image':
      return <ConvertImageTool />;
    case 'rotate-image':
      return <RotateImageTool />;
  }
}
