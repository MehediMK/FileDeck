/**
 * The single source of truth for the tool catalogue.
 *
 * Tool names, blurbs and SEO copy live here because the registry is content, not
 * UI chrome. Everything else (labels, states, errors) stays in the message files.
 * Components are referenced by a serializable key so search and catalogue data
 * can cross the server/client boundary; the key-to-import map lives in
 * `src/components/tools/tool-loader.tsx`.
 */

export type Locale = 'en' | 'bn';
export type Localized = Record<Locale, string>;

export type ToolGroup = 'pdf' | 'image' | 'write' | 'file';
export type ToolStatus = 'ready' | 'planned';
export type ToolRunsOn = 'browser' | 'ai-server';
export type ToolComponentKey =
  | 'word-count'
  | 'merge'
  | 'split'
  | 'remove-pages'
  | 'extract-pages'
  | 'organise'
  | 'compress'
  | 'rotate'
  | 'page-numbers'
  | 'watermark'
  | 'protect'
  | 'unlock'
  | 'jpg-to-pdf'
  | 'pdf-to-jpg'
  | 'pdf-to-png'
  | 'pdf-to-text'
  | 'metadata'
  | 'resize-image'
  | 'compress-image'
  | 'crop-image'
  | 'convert-image'
  | 'rotate-image'
  | 'hash-generator'
  | 'csv-to-json'
  | 'json-to-csv'
  | 'base64'
  | 'qr-code'
  | 'password-generator'
  | 'create-zip'
  | 'unzip'
  | 'change-case'
  | 'format-json'
  | 'bijoy-to-unicode'
  | 'edit-pdf'
  | 'ai-tool';
export type ToolSection =
  | 'organise'
  | 'optimise'
  | 'convert'
  | 'secure'
  | 'edit'
  | 'transform'
  | 'generate'
  | 'pack'
  | 'analyse'
  | 'format'
  | 'text'
  | 'utilities'
  | 'bengali'
  | 'ai';

export type ToolMeta = {
  slug: string;
  group: ToolGroup;
  section: ToolSection;
  name: Localized;
  blurb: Localized;
  accepts: readonly string[];
  runsOn: ToolRunsOn;
  status: ToolStatus;
  phase: 2 | 3 | 4 | 6 | 7;
  componentKey?: ToolComponentKey;
  popular?: boolean;
  seo: {
    title: Localized;
    description: Localized;
  };
};

type ToolSeed = Omit<ToolMeta, 'seo'> & {
  seo?: ToolMeta['seo'];
};

const PDF = ['application/pdf', '.pdf'] as const;
const IMAGE = ['image/jpeg', 'image/png', 'image/webp', '.jpg', '.jpeg', '.png', '.webp'] as const;
const TEXT = [
  'text/plain',
  'text/markdown',
  'text/csv',
  'text/tab-separated-values',
  'application/json',
  '.txt',
  '.md',
  '.csv',
  '.json',
  '.log',
  '.tsv',
] as const;

function defineTool(seed: ToolSeed): ToolMeta {
  return {
    ...seed,
    seo: seed.seo ?? {
      title: seed.name,
      description: seed.blurb,
    },
  };
}

export const tools: readonly ToolMeta[] = [
  // PDF — organise
  defineTool({
    slug: 'merge',
    group: 'pdf',
    section: 'organise',
    name: { en: 'Merge PDF', bn: 'পিডিএফ মার্জ' },
    blurb: {
      en: 'Combine several PDFs into one document, in the order you choose.',
      bn: 'আপনার বেছে নেওয়া ক্রমে একাধিক পিডিএফ একটি ডকুমেন্টে জোড়া দিন।',
    },
    accepts: PDF,
    runsOn: 'browser',
    status: 'ready',
    phase: 3,
    componentKey: 'merge',
    popular: true,
  }),
  defineTool({
    slug: 'split',
    group: 'pdf',
    section: 'organise',
    name: { en: 'Split PDF', bn: 'পিডিএফ স্প্লিট' },
    blurb: {
      en: 'Split a PDF into separate files by page ranges or fixed intervals.',
      bn: 'পেজ রেঞ্জ বা নির্দিষ্ট ব্যবধানে পিডিএফকে আলাদা ফাইলে ভাগ করুন।',
    },
    accepts: PDF,
    runsOn: 'browser',
    status: 'ready',
    phase: 3,
    componentKey: 'split',
  }),
  defineTool({
    slug: 'remove-pages',
    group: 'pdf',
    section: 'organise',
    name: { en: 'Remove pages', bn: 'পেজ মুছুন' },
    blurb: {
      en: 'Delete the pages you do not need and keep the rest in order.',
      bn: 'অপ্রয়োজনীয় পেজ বাদ দিন, বাকিগুলো ক্রমে রাখুন।',
    },
    accepts: PDF,
    runsOn: 'browser',
    status: 'ready',
    phase: 3,
    componentKey: 'remove-pages',
  }),
  defineTool({
    slug: 'extract-pages',
    group: 'pdf',
    section: 'organise',
    name: { en: 'Extract pages', bn: 'পেজ বের করুন' },
    blurb: {
      en: 'Pull selected pages into a new PDF without changing the original.',
      bn: 'মূল ফাইল না বদলে বাছাই করা পেজগুলো নতুন পিডিএফে নিন।',
    },
    accepts: PDF,
    runsOn: 'browser',
    status: 'ready',
    phase: 3,
    componentKey: 'extract-pages',
  }),
  defineTool({
    slug: 'organise',
    group: 'pdf',
    section: 'organise',
    name: { en: 'Organise pages', bn: 'পেজ সাজান' },
    blurb: {
      en: 'Reorder or delete pages and keep the rest in the order you want.',
      bn: 'পেজের ক্রম বদলান বা বাদ দিন, বাকিগুলো পছন্দের ক্রমে রাখুন।',
    },
    accepts: PDF,
    runsOn: 'browser',
    status: 'ready',
    phase: 3,
    componentKey: 'organise',
  }),

  // PDF — optimise and transform
  defineTool({
    slug: 'compress',
    group: 'pdf',
    section: 'optimise',
    name: { en: 'Compress PDF', bn: 'পিডিএফ কমপ্রেস' },
    blurb: {
      en: 'Shrink a PDF with safe clean-up, or stronger image recompression.',
      bn: 'নিরাপদ ক্লিন-আপ বা আরও জোরালো ইমেজ রিকমপ্রেশনে পিডিএফের আকার কমান।',
    },
    accepts: PDF,
    runsOn: 'browser',
    status: 'ready',
    phase: 3,
    componentKey: 'compress',
  }),
  defineTool({
    slug: 'rotate',
    group: 'pdf',
    section: 'transform',
    name: { en: 'Rotate PDF', bn: 'পিডিএফ ঘোরানো' },
    blurb: {
      en: 'Turn pages left or right, or set the correct orientation for the whole file.',
      bn: 'পেজ বাঁয়ে বা ডানে ঘোরান, বা পুরো ফাইলের সঠিক অভিমুখ ঠিক করুন।',
    },
    accepts: PDF,
    runsOn: 'browser',
    status: 'ready',
    phase: 3,
    componentKey: 'rotate',
  }),

  // PDF — edit
  defineTool({
    slug: 'page-numbers',
    group: 'pdf',
    section: 'edit',
    name: { en: 'Page numbers', bn: 'পেজ নম্বর' },
    blurb: {
      en: 'Add clean page numbers with your choice of position and format.',
      bn: 'নিজের পছন্দের অবস্থান ও ফরম্যাটে পরিষ্কার পেজ নম্বর যোগ করুন।',
    },
    accepts: PDF,
    runsOn: 'browser',
    status: 'ready',
    phase: 3,
    componentKey: 'page-numbers',
  }),
  defineTool({
    slug: 'watermark',
    group: 'pdf',
    section: 'edit',
    name: { en: 'Watermark PDF', bn: 'ওয়াটারমার্ক' },
    blurb: {
      en: 'Stamp text across pages with adjustable opacity, size and angle.',
      bn: 'নিয়ন্ত্রণযোগ্য অস্বচ্ছতা, আকার ও কোণে পেজজুড়ে লেখার ছাপ দিন।',
    },
    accepts: PDF,
    runsOn: 'browser',
    status: 'ready',
    phase: 3,
    componentKey: 'watermark',
  }),
  defineTool({
    slug: 'edit-pdf',
    group: 'pdf',
    section: 'edit',
    name: { en: 'Edit PDF', bn: 'পিডিএফ এডিট' },
    blurb: {
      en: 'Change text, add images and shapes, and export a clean PDF.',
      bn: 'লেখা বদলান, ছবি ও আকৃতি যোগ করুন, তারপর পরিষ্কার পিডিএফ রপ্তানি করুন।',
    },
    accepts: PDF,
    runsOn: 'browser',
    status: 'ready',
    phase: 4,
    componentKey: 'edit-pdf',
    popular: true,
  }),
  defineTool({
    slug: 'pdf-summarise',
    group: 'pdf',
    section: 'ai',
    name: { en: 'Summarise PDF', bn: 'পিডিএফ সারাংশ' },
    blurb: {
      en: 'Get the main points of a PDF without reading every page.',
      bn: 'প্রতিটি পেজ না পড়েই পিডিএফের মূল পয়েন্টগুলো জেনে নিন।',
    },
    accepts: PDF,
    runsOn: 'ai-server',
    status: 'ready',
    phase: 6,
    componentKey: 'ai-tool',
  }),
  defineTool({
    slug: 'pdf-translate',
    group: 'pdf',
    section: 'ai',
    name: { en: 'Translate PDF text', bn: 'পিডিএফ অনুবাদ' },
    blurb: {
      en: 'Translate selected text from a PDF into another language.',
      bn: 'পিডিএফের নির্বাচিত লেখা অন্য ভাষায় অনুবাদ করুন।',
    },
    accepts: PDF,
    runsOn: 'ai-server',
    status: 'ready',
    phase: 6,
    componentKey: 'ai-tool',
  }),

  // PDF — secure
  defineTool({
    slug: 'protect',
    group: 'pdf',
    section: 'secure',
    name: { en: 'Protect PDF', bn: 'পিডিএফ সুরক্ষিত করুন' },
    blurb: {
      en: 'Add a password and encryption to a PDF you are about to share.',
      bn: 'শেয়ার করার আগে পিডিএফে পাসওয়ার্ড ও এনক্রিপশন যোগ করুন।',
    },
    accepts: PDF,
    runsOn: 'browser',
    status: 'ready',
    phase: 3,
    componentKey: 'protect',
  }),
  defineTool({
    slug: 'unlock',
    group: 'pdf',
    section: 'secure',
    name: { en: 'Unlock PDF', bn: 'পাসওয়ার্ড সরান' },
    blurb: {
      en: 'Remove a password from a PDF you own, when the document allows it.',
      bn: 'নিজের মালিকানার পিডিএফ থেকে পাসওয়ার্ড সরান, যদি ডকুমেন্ট অনুমতি দেয়।',
    },
    accepts: PDF,
    runsOn: 'browser',
    status: 'ready',
    phase: 3,
    componentKey: 'unlock',
  }),

  // PDF — convert
  defineTool({
    slug: 'jpg-to-pdf',
    group: 'pdf',
    section: 'convert',
    name: { en: 'JPG to PDF', bn: 'জেপিজি থেকে পিডিএফ' },
    blurb: {
      en: 'Turn photos into a single PDF with page size and margin controls.',
      bn: 'পেজ সাইজ ও মার্জিন ঠিক করে ছবিগুলোকে একটি পিডিএফে নিন।',
    },
    accepts: IMAGE,
    runsOn: 'browser',
    status: 'ready',
    phase: 3,
    componentKey: 'jpg-to-pdf',
  }),
  defineTool({
    slug: 'pdf-to-jpg',
    group: 'pdf',
    section: 'convert',
    name: { en: 'PDF to JPG', bn: 'পিডিএফ থেকে জেপিজি' },
    blurb: {
      en: 'Export each page as a JPG image at the quality you choose.',
      bn: 'প্রতিটি পেজ পছন্দের মানে জেপিজি ছবি হিসেবে রপ্তানি করুন।',
    },
    accepts: PDF,
    runsOn: 'browser',
    status: 'ready',
    phase: 3,
    componentKey: 'pdf-to-jpg',
  }),
  defineTool({
    slug: 'pdf-to-png',
    group: 'pdf',
    section: 'convert',
    name: { en: 'PDF to PNG', bn: 'পিডিএফ থেকে পিএনজি' },
    blurb: {
      en: 'Export pages as lossless PNG images for slides or archives.',
      bn: 'স্লাইড বা আর্কাইভের জন্য পেজগুলো লসলেস পিএনজি হিসেবে রপ্তানি করুন।',
    },
    accepts: PDF,
    runsOn: 'browser',
    status: 'ready',
    phase: 3,
    componentKey: 'pdf-to-png',
  }),
  defineTool({
    slug: 'pdf-to-text',
    group: 'pdf',
    section: 'convert',
    name: { en: 'PDF to text', bn: 'পিডিএফ থেকে টেক্সট' },
    blurb: {
      en: 'Extract selectable text while keeping page breaks and reading order.',
      bn: 'পেজ ব্রেক ও পড়ার ক্রম রেখে নির্বাচনযোগ্য লেখা বের করুন।',
    },
    accepts: PDF,
    runsOn: 'browser',
    status: 'ready',
    phase: 3,
    componentKey: 'pdf-to-text',
  }),

  // PDF — utilities
  defineTool({
    slug: 'metadata',
    group: 'pdf',
    section: 'utilities',
    name: { en: 'PDF metadata', bn: 'পিডিএফ মেটাডেটা' },
    blurb: {
      en: 'Read and update the title, author, subject and keywords.',
      bn: 'শিরোনাম, লেখক, বিষয় ও কীওয়ার্ড পড়ুন এবং হালনাগাদ করুন।',
    },
    accepts: PDF,
    runsOn: 'browser',
    status: 'ready',
    phase: 3,
    componentKey: 'metadata',
  }),

  // Image
  defineTool({
    slug: 'resize-image',
    group: 'image',
    section: 'transform',
    name: { en: 'Resize image', bn: 'ছবি রিসাইজ' },
    blurb: {
      en: 'Set exact pixel or percentage dimensions with aspect-ratio lock.',
      bn: 'অ্যাসপেক্ট রেশিও লক রেখে নির্দিষ্ট পিক্সেল বা শতাংশ মাপ দিন।',
    },
    accepts: IMAGE,
    runsOn: 'browser',
    status: 'ready',
    phase: 3,
    componentKey: 'resize-image',
  }),
  defineTool({
    slug: 'compress-image',
    group: 'image',
    section: 'optimise',
    name: { en: 'Compress image', bn: 'ছবি কমপ্রেস' },
    blurb: {
      en: 'Reduce file size for forms and websites while keeping photos usable.',
      bn: 'ফর্ম ও ওয়েবসাইটের জন্য ফাইলের আকার কমান, ছবি ব্যবহারযোগ্য রেখে।',
    },
    accepts: IMAGE,
    runsOn: 'browser',
    status: 'ready',
    phase: 3,
    componentKey: 'compress-image',
    popular: true,
  }),
  defineTool({
    slug: 'crop-image',
    group: 'image',
    section: 'transform',
    name: { en: 'Crop image', bn: 'ছবি ক্রপ' },
    blurb: {
      en: 'Crop with a free selection or a fixed aspect ratio and preview the result.',
      bn: 'মুক্ত নির্বাচন বা নির্দিষ্ট অনুপাতে ক্রপ করুন এবং ফলাফল দেখে নিন।',
    },
    accepts: IMAGE,
    runsOn: 'browser',
    status: 'ready',
    phase: 3,
    componentKey: 'crop-image',
  }),
  defineTool({
    slug: 'convert-image',
    group: 'image',
    section: 'convert',
    name: { en: 'Convert image', bn: 'ছবি কনভার্ট' },
    blurb: {
      en: 'Convert between JPG, PNG and WebP in your browser.',
      bn: 'ব্রাউজারেই জেপিজি, পিএনজি ও ওয়েবপি-র মধ্যে রূপান্তর করুন।',
    },
    accepts: IMAGE,
    runsOn: 'browser',
    status: 'ready',
    phase: 3,
    componentKey: 'convert-image',
  }),
  defineTool({
    slug: 'rotate-image',
    group: 'image',
    section: 'transform',
    name: { en: 'Rotate image', bn: 'ছবি ঘোরানো' },
    blurb: {
      en: 'Rotate or flip an image in your browser and choose the output format.',
      bn: 'ব্রাউজারেই ছবি ঘোরান বা উল্টে দিন, আউটপুট ফরম্যাট বেছে নিন।',
    },
    accepts: IMAGE,
    runsOn: 'browser',
    status: 'ready',
    phase: 3,
    componentKey: 'rotate-image',
  }),

  // File and data — analysis
  defineTool({
    slug: 'word-count',
    group: 'file',
    section: 'analyse',
    name: { en: 'Word count', bn: 'শব্দ গণনা' },
    blurb: {
      en: 'Count words, characters, sentences and paragraphs in text files or pasted text.',
      bn: 'টেক্সট ফাইল বা পেস্ট করা লেখায় শব্দ, অক্ষর, বাক্য ও অনুচ্ছেদ গুনুন।',
    },
    accepts: TEXT,
    runsOn: 'browser',
    status: 'ready',
    phase: 2,
    componentKey: 'word-count',
    popular: true,
  }),
  defineTool({
    slug: 'hash-generator',
    group: 'file',
    section: 'analyse',
    name: { en: 'Hash generator', bn: 'হ্যাশ তৈরি' },
    blurb: {
      en: 'Create SHA-256, SHA-384 or SHA-512 hashes for a file or text.',
      bn: 'ফাইল বা লেখার জন্য SHA-256, SHA-384 বা SHA-512 হ্যাশ তৈরি করুন।',
    },
    accepts: [...PDF, ...IMAGE, ...TEXT],
    runsOn: 'browser',
    status: 'ready',
    phase: 4,
    componentKey: 'hash-generator',
  }),

  // File and data — convert
  defineTool({
    slug: 'csv-to-json',
    group: 'file',
    section: 'convert',
    name: { en: 'CSV to JSON', bn: 'সিএসভি থেকে জেসন' },
    blurb: {
      en: 'Convert CSV rows into clean JSON with sensible type detection.',
      bn: 'সিএসভি সারিগুলোকে যুক্তিসঙ্গত টাইপ শনাক্তকরণসহ পরিষ্কার জেসনে রূপান্তর করুন।',
    },
    accepts: ['text/csv', '.csv'],
    runsOn: 'browser',
    status: 'ready',
    phase: 4,
    componentKey: 'csv-to-json',
    popular: true,
  }),
  defineTool({
    slug: 'json-to-csv',
    group: 'file',
    section: 'convert',
    name: { en: 'JSON to CSV', bn: 'জেসন থেকে সিএসভি' },
    blurb: {
      en: 'Turn an array of JSON objects into a CSV that opens in any spreadsheet.',
      bn: 'জেসন অবজেক্টের অ্যারে থেকে এমন সিএসভি বানান যা যেকোনো স্প্রেডশিটে খোলে।',
    },
    accepts: ['application/json', '.json'],
    runsOn: 'browser',
    status: 'ready',
    phase: 4,
    componentKey: 'json-to-csv',
  }),
  defineTool({
    slug: 'base64',
    group: 'file',
    section: 'convert',
    name: { en: 'Base64', bn: 'বেস৬৪' },
    blurb: {
      en: 'Encode text to Base64 or decode it back, locally and safely.',
      bn: 'লেখা লোকালি বেস৬৪-এ এনকোড করুন বা আবার ডিকোড করুন।',
    },
    accepts: TEXT,
    runsOn: 'browser',
    status: 'ready',
    phase: 4,
    componentKey: 'base64',
  }),

  // File and data — generate
  defineTool({
    slug: 'qr-code',
    group: 'file',
    section: 'generate',
    name: { en: 'QR code', bn: 'কিউআর কোড' },
    blurb: {
      en: 'Create a QR code for a link, text or contact details and download it as an image.',
      bn: 'লিংক, লেখা বা যোগাযোগের তথ্যের কিউআর কোড বানিয়ে ছবি হিসেবে নামান।',
    },
    accepts: TEXT,
    runsOn: 'browser',
    status: 'ready',
    phase: 4,
    componentKey: 'qr-code',
    popular: true,
  }),
  defineTool({
    slug: 'password-generator',
    group: 'file',
    section: 'generate',
    name: { en: 'Password generator', bn: 'পাসওয়ার্ড তৈরি' },
    blurb: {
      en: 'Generate strong passwords with the length and character sets you choose.',
      bn: 'নিজের পছন্দের দৈর্ঘ্য ও অক্ষর সেটে শক্তিশালী পাসওয়ার্ড তৈরি করুন।',
    },
    accepts: [],
    runsOn: 'browser',
    status: 'ready',
    phase: 4,
    componentKey: 'password-generator',
    popular: true,
  }),

  // File and data — pack
  defineTool({
    slug: 'create-zip',
    group: 'file',
    section: 'pack',
    name: { en: 'Create ZIP', bn: 'জিপ তৈরি' },
    blurb: {
      en: 'Pack several files into one ZIP archive locally.',
      bn: 'একাধিক ফাইল লোকালি একটি জিপ আর্কাইভে প্যাক করুন।',
    },
    accepts: [],
    runsOn: 'browser',
    status: 'ready',
    phase: 4,
    componentKey: 'create-zip',
  }),
  defineTool({
    slug: 'unzip',
    group: 'file',
    section: 'pack',
    name: { en: 'Unzip', bn: 'জিপ খুলুন' },
    blurb: {
      en: 'Open a ZIP archive, inspect its contents and download the files you need.',
      bn: 'জিপ আর্কাইভ খুলে ভেতরের ফাইল দেখুন এবং দরকারি ফাইল নামান।',
    },
    accepts: ['application/zip', '.zip'],
    runsOn: 'browser',
    status: 'ready',
    phase: 4,
    componentKey: 'unzip',
  }),

  // File and data — text
  defineTool({
    slug: 'change-case',
    group: 'file',
    section: 'text',
    name: { en: 'Change case', bn: 'কেস পরিবর্তন' },
    blurb: {
      en: 'Switch text between upper, lower, title and sentence case.',
      bn: 'লেখা বড় হাত, ছোট হাত, শিরোনাম ও বাক্য কেসে বদলান।',
    },
    accepts: TEXT,
    runsOn: 'browser',
    status: 'ready',
    phase: 4,
    componentKey: 'change-case',
  }),
  defineTool({
    slug: 'format-json',
    group: 'file',
    section: 'format',
    name: { en: 'Format JSON', bn: 'জেসন ফরম্যাট' },
    blurb: {
      en: 'Pretty-print or minify JSON and catch syntax errors with a line number.',
      bn: 'জেসন সুন্দরভাবে সাজান বা মিনিফাই করুন এবং লাইন নম্বরসহ সিনট্যাক্স ত্রুটি ধরুন।',
    },
    accepts: ['application/json', '.json'],
    runsOn: 'browser',
    status: 'ready',
    phase: 4,
    componentKey: 'format-json',
  }),

  // File and data — Bengali
  defineTool({
    slug: 'bijoy-to-unicode',
    group: 'file',
    section: 'bengali',
    name: { en: 'Bijoy to Unicode', bn: 'বিজয় থেকে ইউনিকোড' },
    blurb: {
      en: 'Convert legacy Bijoy text into standard Unicode Bengali.',
      bn: 'পুরোনো বিজয় লেখাকে আদর্শ ইউনিকোড বাংলায় রূপান্তর করুন।',
    },
    accepts: TEXT,
    runsOn: 'browser',
    status: 'ready',
    phase: 4,
    componentKey: 'bijoy-to-unicode',
  }),

  // Writing — AI (Phase 6)
  defineTool({
    slug: 'paragraph-writer',
    group: 'write',
    section: 'ai',
    name: { en: 'Paragraph writer', bn: 'অনুচ্ছেদ লেখক' },
    blurb: {
      en: 'Turn a topic or prompt into a well-structured paragraph.',
      bn: 'একটি বিষয় বা ইঙ্গিত থেকে সুসংগঠিত অনুচ্ছেদ লিখুন।',
    },
    accepts: TEXT,
    runsOn: 'ai-server',
    status: 'ready',
    phase: 6,
    componentKey: 'ai-tool',
  }),
  defineTool({
    slug: 'essay-writer',
    group: 'write',
    section: 'ai',
    name: { en: 'Essay writer', bn: 'প্রবন্ধ লেখক' },
    blurb: {
      en: 'Draft an essay with a clear introduction, argument and conclusion.',
      bn: 'ভূমিকা, যুক্তি ও উপসংহারসহ প্রবন্ধের খসড়া তৈরি করুন।',
    },
    accepts: TEXT,
    runsOn: 'ai-server',
    status: 'ready',
    phase: 6,
    componentKey: 'ai-tool',
  }),
  defineTool({
    slug: 'article-writer',
    group: 'write',
    section: 'ai',
    name: { en: 'Article writer', bn: 'নিবন্ধ লেখক' },
    blurb: {
      en: 'Write an article with a useful headline and readable sections.',
      bn: 'পাঠকের জন্য পরিষ্কার শিরোনাম ও উপশিরোনামসহ নিবন্ধ লিখুন।',
    },
    accepts: TEXT,
    runsOn: 'ai-server',
    status: 'ready',
    phase: 6,
    componentKey: 'ai-tool',
  }),
  defineTool({
    slug: 'text-completion',
    group: 'write',
    section: 'ai',
    name: { en: 'Text completion', bn: 'লেখা সম্পূর্ণ করুন' },
    blurb: {
      en: 'Finish a sentence or paragraph in a natural voice.',
      bn: 'আপনার শুরু করা বাক্য বা অনুচ্ছেদ স্বাভাবিকভাবে সম্পূর্ণ করুন।',
    },
    accepts: TEXT,
    runsOn: 'ai-server',
    status: 'ready',
    phase: 6,
    componentKey: 'ai-tool',
  }),
  defineTool({
    slug: 'story-writer',
    group: 'write',
    section: 'ai',
    name: { en: 'Story writer', bn: 'গল্প লেখক' },
    blurb: {
      en: 'Draft a short story with character, setting and a turn.',
      bn: 'চরিত্র, পরিবেশ ও মোড়সহ ছোট গল্পের খসড়া তৈরি করুন।',
    },
    accepts: TEXT,
    runsOn: 'ai-server',
    status: 'ready',
    phase: 6,
    componentKey: 'ai-tool',
  }),
  defineTool({
    slug: 'email-writer',
    group: 'write',
    section: 'ai',
    name: { en: 'Email writer', bn: 'ইমেইল লেখক' },
    blurb: {
      en: 'Draft a formal or friendly email in the tone you choose.',
      bn: 'আনুষ্ঠানিক বা বন্ধুত্বপূর্ণ ইমেইলের খসড়া লিখুন, সুর নিজে বেছে নিন।',
    },
    accepts: TEXT,
    runsOn: 'ai-server',
    status: 'ready',
    phase: 6,
    componentKey: 'ai-tool',
    popular: true,
  }),
  defineTool({
    slug: 'rewrite',
    group: 'write',
    section: 'ai',
    name: { en: 'Rewrite', bn: 'রিরাইট' },
    blurb: {
      en: 'Rewrite sentences for clarity while keeping the meaning.',
      bn: 'অর্থ ঠিক রেখে বাক্য পরিষ্কার ও সহজ করে নতুন করে লিখুন।',
    },
    accepts: TEXT,
    runsOn: 'ai-server',
    status: 'ready',
    phase: 6,
    componentKey: 'ai-tool',
  }),
  defineTool({
    slug: 'grammar-fix',
    group: 'write',
    section: 'ai',
    name: { en: 'Grammar fix', bn: 'ব্যাকরণ ঠিক করুন' },
    blurb: {
      en: 'Find spelling, grammar and punctuation mistakes and fix them.',
      bn: 'বানান, ব্যাকরণ ও যতিচিহ্নের ভুল ধরিয়ে ঠিক করুন।',
    },
    accepts: TEXT,
    runsOn: 'ai-server',
    status: 'ready',
    phase: 6,
    componentKey: 'ai-tool',
  }),
  defineTool({
    slug: 'improve-writing',
    group: 'write',
    section: 'ai',
    name: { en: 'Improve writing', bn: 'লেখা উন্নত করুন' },
    blurb: {
      en: 'Make the same message clearer, tighter and stronger.',
      bn: 'একই বার্তা আরও স্পষ্ট, সংক্ষিপ্ত ও শক্তিশালী করুন।',
    },
    accepts: TEXT,
    runsOn: 'ai-server',
    status: 'ready',
    phase: 6,
    componentKey: 'ai-tool',
  }),
  defineTool({
    slug: 'humanise',
    group: 'write',
    section: 'ai',
    name: { en: 'Humanise text', bn: 'লেখা স্বাভাবিক করুন' },
    blurb: {
      en: 'Make machine-sounding text read more naturally.',
      bn: 'যন্ত্রের মতো শোনানো লেখাকে আরও স্বাভাবিক ও মানুষের মতো করুন।',
    },
    accepts: TEXT,
    runsOn: 'ai-server',
    status: 'ready',
    phase: 6,
    componentKey: 'ai-tool',
  }),
  defineTool({
    slug: 'summarise',
    group: 'write',
    section: 'ai',
    name: { en: 'Summarise', bn: 'সারাংশ' },
    blurb: {
      en: 'Pull the main points out of a long piece of writing.',
      bn: 'দীর্ঘ লেখা থেকে মূল পয়েন্টগুলো সংক্ষেপে বের করুন।',
    },
    accepts: TEXT,
    runsOn: 'ai-server',
    status: 'ready',
    phase: 6,
    componentKey: 'ai-tool',
  }),
  defineTool({
    slug: 'change-tone',
    group: 'write',
    section: 'ai',
    name: { en: 'Change tone', bn: 'সুর বদলান' },
    blurb: {
      en: 'Rewrite the same message as formal, friendly or confident.',
      bn: 'একই বার্তা আনুষ্ঠানিক, বন্ধুত্বপূর্ণ বা আত্মবিশ্বাসী সুরে লিখুন।',
    },
    accepts: TEXT,
    runsOn: 'ai-server',
    status: 'ready',
    phase: 6,
    componentKey: 'ai-tool',
  }),
  defineTool({
    slug: 'outline',
    group: 'write',
    section: 'ai',
    name: { en: 'Outline', bn: 'আউটলাইন' },
    blurb: {
      en: 'Build a logical outline for a piece or a presentation.',
      bn: 'লেখা বা উপস্থাপনার জন্য যুক্তিসঙ্গত আউটলাইন তৈরি করুন।',
    },
    accepts: TEXT,
    runsOn: 'ai-server',
    status: 'ready',
    phase: 6,
    componentKey: 'ai-tool',
  }),
  defineTool({
    slug: 'idea-generator',
    group: 'write',
    section: 'ai',
    name: { en: 'Idea generator', bn: 'আইডিয়া জেনারেটর' },
    blurb: {
      en: 'Get fresh ideas for a topic, a post or a project.',
      bn: 'একটি বিষয়ে লেখা, কনটেন্ট বা প্রকল্পের জন্য নতুন আইডিয়া পান।',
    },
    accepts: TEXT,
    runsOn: 'ai-server',
    status: 'ready',
    phase: 6,
    componentKey: 'ai-tool',
  }),
  defineTool({
    slug: 'instagram-caption',
    group: 'write',
    section: 'ai',
    name: { en: 'Instagram caption', bn: 'ইনস্টাগ্রাম ক্যাপশন' },
    blurb: {
      en: 'Write short, engaging captions for a photo or topic.',
      bn: 'ছবি বা বিষয়ের জন্য ছোট, আকর্ষণীয় ইনস্টাগ্রাম ক্যাপশন লিখুন।',
    },
    accepts: TEXT,
    runsOn: 'ai-server',
    status: 'ready',
    phase: 6,
    componentKey: 'ai-tool',
  }),
  defineTool({
    slug: 'linkedin-post',
    group: 'write',
    section: 'ai',
    name: { en: 'LinkedIn post', bn: 'লিংকডইন পোস্ট' },
    blurb: {
      en: 'Create a professional LinkedIn post from your experience.',
      bn: 'পেশাদার, ব্যক্তিগত অভিজ্ঞতাভিত্তিক লিংকডইন পোস্ট তৈরি করুন।',
    },
    accepts: TEXT,
    runsOn: 'ai-server',
    status: 'ready',
    phase: 6,
    componentKey: 'ai-tool',
  }),
  defineTool({
    slug: 'headline-writer',
    group: 'write',
    section: 'ai',
    name: { en: 'Headline writer', bn: 'হেডলাইন লেখক' },
    blurb: {
      en: 'Generate several headline options that earn attention.',
      bn: 'নিবন্ধ বা বিজ্ঞাপনের জন্য মনোযোগ ধরা শিরোনামের কয়েকটি বিকল্প তৈরি করুন।',
    },
    accepts: TEXT,
    runsOn: 'ai-server',
    status: 'ready',
    phase: 6,
    componentKey: 'ai-tool',
  }),
  defineTool({
    slug: 'faq-generator',
    group: 'write',
    section: 'ai',
    name: { en: 'FAQ generator', bn: 'প্রশ্নোত্তর তৈরি' },
    blurb: {
      en: 'Turn a topic or document into useful questions and answers.',
      bn: 'একটি বিষয় বা নথি থেকে সাধারণ প্রশ্ন ও উত্তর তৈরি করুন।',
    },
    accepts: TEXT,
    runsOn: 'ai-server',
    status: 'ready',
    phase: 6,
    componentKey: 'ai-tool',
  }),
  defineTool({
    slug: 'business-name',
    group: 'write',
    section: 'ai',
    name: { en: 'Business name', bn: 'ব্যবসার নাম' },
    blurb: {
      en: 'Generate name ideas that fit your business and values.',
      bn: 'আপনার ব্যবসার ধরন ও মূল্যবোধ মিলিয়ে নামের আইডিয়া তৈরি করুন।',
    },
    accepts: TEXT,
    runsOn: 'ai-server',
    status: 'ready',
    phase: 6,
    componentKey: 'ai-tool',
  }),
  defineTool({
    slug: 'video-script',
    group: 'write',
    section: 'ai',
    name: { en: 'Video script', bn: 'ভিডিও স্ক্রিপ্ট' },
    blurb: {
      en: 'Write a video script with scenes, dialogue and voiceover.',
      bn: 'ভিডিওর জন্য দৃশ্য, সংলাপ ও ভয়েসওভারসহ স্ক্রিপ্ট লিখুন।',
    },
    accepts: TEXT,
    runsOn: 'ai-server',
    status: 'ready',
    phase: 6,
    componentKey: 'ai-tool',
  }),
  defineTool({
    slug: 'product-description',
    group: 'write',
    section: 'ai',
    name: { en: 'Product description', bn: 'পণ্যের বিবরণ' },
    blurb: {
      en: 'Turn product features into a clear, persuasive description.',
      bn: 'পণ্যের বৈশিষ্ট্য থেকে বিক্রয়যোগ্য, স্পষ্ট বিবরণ লিখুন।',
    },
    accepts: TEXT,
    runsOn: 'ai-server',
    status: 'ready',
    phase: 6,
    componentKey: 'ai-tool',
  }),
];

export function getTool(slug: string): ToolMeta | undefined {
  return tools.find((tool) => tool.slug === slug);
}

export function getReadyTools(): ToolMeta[] {
  return tools.filter((tool) => tool.status === 'ready');
}

export function getPopularTools(): ToolMeta[] {
  return tools.filter((tool) => tool.popular);
}

export function countToolsByGroup(): Record<ToolGroup, number> {
  const counts: Record<ToolGroup, number> = { pdf: 0, image: 0, write: 0, file: 0 };
  for (const tool of tools) {
    counts[tool.group] += 1;
  }
  return counts;
}

export function relatedTools(tool: ToolMeta, limit = 3): ToolMeta[] {
  return tools
    .filter((candidate) => candidate.group === tool.group && candidate.slug !== tool.slug)
    .sort((a, b) => {
      if (a.status !== b.status) return a.status === 'ready' ? -1 : 1;
      return a.name.en.localeCompare(b.name.en);
    })
    .slice(0, limit);
}
