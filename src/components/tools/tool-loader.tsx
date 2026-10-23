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

// Phase 7 — Tier 2 tools
const loadPdfT2Tools = () => import('./pdf/pdf-t2-tools');
const loadPdfT2Edit = () => import('./pdf/pdf-t2-edit-tools');
const loadPdfT2Convert = () => import('./pdf/pdf-t2-convert-tools');
const loadImageT2 = () => import('./image/image-t2-tools');
const loadImageT2Utils = () => import('./image/image-t2-utils-tools');
const loadOcrT2 = () => import('./ocr/ocr-t2-tools');
const loadDataT2 = () => import('./file/data-t2-tools');

const SignPdfTool = dynamic(() => loadPdfT2Edit().then((module) => module.SignPdfTool), {
  ssr: false,
  loading,
});
const RedactPdfTool = dynamic(() => loadPdfT2Edit().then((module) => module.RedactPdfTool), {
  ssr: false,
  loading,
});
const ComparePdfTool = dynamic(() => loadPdfT2Tools().then((module) => module.ComparePdfTool), {
  ssr: false,
  loading,
});
const FlattenPdfTool = dynamic(() => loadPdfT2Tools().then((module) => module.FlattenPdfTool), {
  ssr: false,
  loading,
});
const GrayscalePdfTool = dynamic(() => loadPdfT2Tools().then((module) => module.GrayscalePdfTool), {
  ssr: false,
  loading,
});
const CropTool = dynamic(() => loadPdfT2Tools().then((module) => module.CropPdfTool), {
  ssr: false,
  loading,
});
const PageSizeTool = dynamic(() => loadPdfT2Tools().then((module) => module.PageSizePdfTool), {
  ssr: false,
  loading,
});
const NUpTool = dynamic(() => loadPdfT2Tools().then((module) => module.NUpPdfTool), {
  ssr: false,
  loading,
});
const FillFormsTool = dynamic(() => loadPdfT2Edit().then((module) => module.FillFormsTool), {
  ssr: false,
  loading,
});
const ScanToPdfTool = dynamic(() => loadPdfT2Convert().then((module) => module.ScanToPdfTool), {
  ssr: false,
  loading,
});
const PdfOcrTool = dynamic(() => loadOcrT2().then((module) => module.PdfOcrTool), {
  ssr: false,
  loading,
});
const RepairTool = dynamic(() => loadPdfT2Tools().then((module) => module.RepairPdfTool), {
  ssr: false,
  loading,
});
const MarkdownToPdfTool = dynamic(
  () => loadPdfT2Convert().then((module) => module.MarkdownToPdfTool),
  { ssr: false, loading },
);
const TextToPdfTool = dynamic(() => loadPdfT2Convert().then((module) => module.TextToPdfTool), {
  ssr: false,
  loading,
});
const HtmlToPdfTool = dynamic(() => loadPdfT2Convert().then((module) => module.HtmlToPdfTool), {
  ssr: false,
  loading,
});
const PdfToMarkdownTool = dynamic(
  () => loadPdfT2Tools().then((module) => module.PdfToMarkdownTool),
  { ssr: false, loading },
);
const WorkflowTool = dynamic(() => loadPdfT2Convert().then((module) => module.WorkflowTool), {
  ssr: false,
  loading,
});

const ImageTextTool = dynamic(() => loadImageT2().then((module) => module.TextImageTool), {
  ssr: false,
  loading,
});
const ImageBorderTool = dynamic(() => loadImageT2().then((module) => module.BorderImageTool), {
  ssr: false,
  loading,
});
const RoundedCornersTool = dynamic(() => loadImageT2().then((module) => module.RoundedImageTool), {
  ssr: false,
  loading,
});
const ImageEffectsTool = dynamic(() => loadImageT2().then((module) => module.EffectsImageTool), {
  ssr: false,
  loading,
});
const ImageTransparencyTool = dynamic(
  () => loadImageT2().then((module) => module.TransparencyImageTool),
  { ssr: false, loading },
);
const MemeTool = dynamic(() => loadImageT2().then((module) => module.MemeTool), {
  ssr: false,
  loading,
});
const CombineImagesTool = dynamic(() => loadImageT2().then((module) => module.CombineImagesTool), {
  ssr: false,
  loading,
});
const CollageTool = dynamic(() => loadImageT2().then((module) => module.CollageTool), {
  ssr: false,
  loading,
});
const SplitImageTool = dynamic(() => loadImageT2().then((module) => module.SplitImageTool), {
  ssr: false,
  loading,
});
const ImageOcrTool = dynamic(() => loadOcrT2().then((module) => module.ImageOcrTool), {
  ssr: false,
  loading,
});
const ImageBase64Tool = dynamic(
  () => loadImageT2Utils().then((module) => module.ImageBase64Tool),
  { ssr: false, loading },
);
const ColorExtractorTool = dynamic(
  () => loadImageT2Utils().then((module) => module.ColorExtractorTool),
  { ssr: false, loading },
);
const UpscaleImageTool = dynamic(() => loadImageT2().then((module) => module.UpscaleImageTool), {
  ssr: false,
  loading,
});

const JsonToXmlTool = dynamic(
  () => loadDataT2().then((module) => module.XmlTool),
  { ssr: false, loading },
);
const CsvToExcelTool = dynamic(
  () => loadDataT2().then((module) => module.CsvToExcelTool),
  { ssr: false, loading },
);
const ExcelToCsvTool = dynamic(
  () => loadDataT2().then((module) => module.ExcelToCsvTool),
  { ssr: false, loading },
);
const CsvSplitTool = dynamic(
  () => loadDataT2().then((module) => module.CsvSplitTool),
  { ssr: false, loading },
);
const EpochTool = dynamic(() => loadDataT2().then((module) => module.EpochTool), {
  ssr: false,
  loading,
});
const LoremGeneratorTool = dynamic(() => loadDataT2().then((module) => module.LoremTool), {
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
    // Phase 7 — PDF extras
    case 'sign-pdf':
      return <SignPdfTool />;
    case 'redact':
      return <RedactPdfTool />;
    case 'compare':
      return <ComparePdfTool />;
    case 'flatten':
      return <FlattenPdfTool />;
    case 'grayscale':
      return <GrayscalePdfTool />;
    case 'crop-pdf':
      return <CropTool />;
    case 'page-size':
      return <PageSizeTool />;
    case 'n-up':
      return <NUpTool />;
    case 'fill-forms':
      return <FillFormsTool />;
    case 'scan-to-pdf':
      return <ScanToPdfTool />;
    case 'pdf-ocr':
      return <PdfOcrTool />;
    case 'repair':
      return <RepairTool />;
    case 'markdown-to-pdf':
      return <MarkdownToPdfTool />;
    case 'text-to-pdf':
      return <TextToPdfTool />;
    case 'html-to-pdf':
      return <HtmlToPdfTool />;
    case 'pdf-to-markdown':
      return <PdfToMarkdownTool />;
    case 'workflow':
      return <WorkflowTool />;
    // Phase 7 — image extras
    case 'image-text':
      return <ImageTextTool />;
    case 'image-border':
      return <ImageBorderTool />;
    case 'rounded-corners':
      return <RoundedCornersTool />;
    case 'image-effects':
      return <ImageEffectsTool />;
    case 'image-transparency':
      return <ImageTransparencyTool />;
    case 'meme':
      return <MemeTool />;
    case 'combine-images':
      return <CombineImagesTool />;
    case 'collage':
      return <CollageTool />;
    case 'split-image':
      return <SplitImageTool />;
    case 'image-ocr':
      return <ImageOcrTool />;
    case 'image-base64':
      return <ImageBase64Tool />;
    case 'color-extractor':
      return <ColorExtractorTool />;
    case 'upscale-image':
      return <UpscaleImageTool />;
    // Phase 7 — data extras
    case 'xml-to-json':
      return <JsonToXmlTool direction="xml-to-json" />;
    case 'json-to-xml':
      return <JsonToXmlTool direction="json-to-xml" />;
    case 'csv-to-excel':
      return <CsvToExcelTool />;
    case 'excel-to-csv':
      return <ExcelToCsvTool />;
    case 'csv-split':
      return <CsvSplitTool />;
    case 'epoch-converter':
      return <EpochTool />;
    case 'lorem-generator':
      return <LoremGeneratorTool />;
  }
}
