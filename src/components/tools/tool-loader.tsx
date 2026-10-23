'use client';

import dynamic from 'next/dynamic';
import { isAiToolSlug, type AiToolSlug } from '@/tools/ai/types';
import type { ToolComponentKey } from '@/tools/registry';
import { ToolLoading } from './tool-loading';

const loading = () => <ToolLoading />;

const WordCountTool = dynamic(
  () => import('./word-count-tool').then((module) => module.WordCountTool),
  { ssr: false, loading },
);

const AiTool = dynamic(
  () => import('@/components/tools/ai/ai-tool').then((module) => module.AiTool),
  { ssr: false, loading },
);

const loadPdfTools = () => import('./pdf/pdf-tools');
const loadImageTools = () => import('./image/image-tools');
const loadTextTools = () => import('./file/text-tools');
const loadZipTools = () => import('./file/zip-tools');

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
const EditPdfTool = dynamic(
  () => import('./pdf/edit-pdf-tool').then((module) => module.EditPdfTool),
  { ssr: false, loading },
);

const HashTool = dynamic(() => import('./file/hash-tool').then((module) => module.HashTool), {
  ssr: false,
  loading,
});
const QrTool = dynamic(() => import('./file/qr-tool').then((module) => module.QrTool), {
  ssr: false,
  loading,
});
const PasswordTool = dynamic(
  () => import('./file/password-tool').then((module) => module.PasswordTool),
  { ssr: false, loading },
);
const CsvToJsonTool = dynamic(() => loadTextTools().then((module) => module.CsvTool), {
  ssr: false,
  loading,
});
const JsonToCsvTool = dynamic(() => loadTextTools().then((module) => module.CsvTool), {
  ssr: false,
  loading,
});
const Base64Tool = dynamic(() => loadTextTools().then((module) => module.Base64Tool), {
  ssr: false,
  loading,
});
const CaseTool = dynamic(() => loadTextTools().then((module) => module.CaseTool), {
  ssr: false,
  loading,
});
const JsonFormatTool = dynamic(() => loadTextTools().then((module) => module.JsonFormatTool), {
  ssr: false,
  loading,
});
const BijoyTool = dynamic(() => loadTextTools().then((module) => module.BijoyTool), {
  ssr: false,
  loading,
});
const CreateZipTool = dynamic(() => loadZipTools().then((module) => module.CreateZipTool), {
  ssr: false,
  loading,
});
const UnzipTool = dynamic(() => loadZipTools().then((module) => module.UnzipTool), {
  ssr: false,
  loading,
});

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

type ToolLoaderProps = {
  componentKey: ToolComponentKey;
  slug?: string;
};

export function ToolLoader({ componentKey, slug }: ToolLoaderProps) {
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
    case 'edit-pdf':
      return <EditPdfTool />;
    case 'hash-generator':
      return <HashTool />;
    case 'qr-code':
      return <QrTool />;
    case 'password-generator':
      return <PasswordTool />;
    case 'csv-to-json':
      return <CsvToJsonTool direction="csv-to-json" />;
    case 'json-to-csv':
      return <JsonToCsvTool direction="json-to-csv" />;
    case 'base64':
      return <Base64Tool />;
    case 'change-case':
      return <CaseTool />;
    case 'format-json':
      return <JsonFormatTool />;
    case 'bijoy-to-unicode':
      return <BijoyTool />;
    case 'create-zip':
      return <CreateZipTool />;
    case 'unzip':
      return <UnzipTool />;
    case 'ai-tool': {
      if (!slug || !isAiToolSlug(slug)) return null;
      return <AiTool slug={slug as AiToolSlug} />;
    }
  }
}
