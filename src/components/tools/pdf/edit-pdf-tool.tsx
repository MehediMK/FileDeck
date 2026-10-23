'use client';

import {
  useEffect,
  useReducer,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { useTranslations } from 'next-intl';
import type { PageViewport, PDFDocumentProxy } from 'pdfjs-dist';
import { buttonClass } from '@/components/button-link';
import { downloadBlob, safeBaseName } from '@/lib/download';
import {
  readEditorPageInfo,
  readEditorTextItems,
  renderEditorPage,
  type EditorPageInfo,
  type EditorTextItemInfo,
} from '@/lib/pdf-editor-render';
import { openPdfBytes, type OpenPdf } from '@/lib/pdf-render';
import { exportPdfInWorker } from '@/tools/pdf/editor-client';
import {
  countPageTextOperators,
  type EditorDocumentState,
  type EditorItem,
  type EditorRemoval,
  type EditorShapeItem,
  type EditorTextItem,
} from '@/tools/pdf/editor';
import { toToolError, type ToolErrorCode } from '@/tools/tool-error';
import { containsBengali, hasUnsupportedPdfText } from '@/tools/pdf/text-support';
import { FileDrop } from '../file-drop';

type Stage = 'empty' | 'loading' | 'editor' | 'exporting' | 'done' | 'error';
type Tool = 'select' | 'text' | 'rect' | 'ellipse' | 'arrow' | 'draw' | 'highlight';
type ShapeTool = Exclude<Tool, 'select' | 'text'>;
type Selection = { kind: 'item'; id: string } | { kind: 'text'; index: number } | null;

type DragState = {
  mode: 'move' | 'resize';
  id: string;
  start: { x: number; y: number };
  original: EditorItem;
};

type HistoryState = {
  past: EditorDocumentState[];
  present: EditorDocumentState;
  future: EditorDocumentState[];
};

type HistoryAction =
  | { type: 'commit'; next: EditorDocumentState }
  | { type: 'begin' }
  | { type: 'replace'; next: EditorDocumentState }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'reset' };

const EMPTY_STATE: EditorDocumentState = { items: [], removals: [] };

function historyReducer(state: HistoryState, action: HistoryAction): HistoryState {
  switch (action.type) {
    case 'commit':
      return {
        past: [...state.past, state.present].slice(-40),
        present: action.next,
        future: [],
      };
    case 'begin':
      return {
        past: [...state.past, state.present].slice(-40),
        present: state.present,
        future: [],
      };
    case 'replace':
      return { ...state, present: action.next };
    case 'undo': {
      const previous = state.past[state.past.length - 1];
      if (!previous) return state;
      return {
        past: state.past.slice(0, -1),
        present: previous,
        future: [state.present, ...state.future].slice(0, 40),
      };
    }
    case 'redo': {
      const next = state.future[0];
      if (!next) return state;
      return {
        past: [...state.past, state.present].slice(-40),
        present: next,
        future: state.future.slice(1),
      };
    }
    case 'reset':
      return { past: [], present: EMPTY_STATE, future: [] };
    default:
      return state;
  }
}

export function EditPdfTool() {
  const t = useTranslations('PdfEditor');
  const errors = useTranslations('PdfEditor.errors');
  const [stage, setStage] = useState<Stage>('empty');
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [pageNumber, setPageNumber] = useState(1);
  const [pageInfo, setPageInfo] = useState<EditorPageInfo | null>(null);
  const [zoom, setZoom] = useState(1.15);
  const [viewport, setViewport] = useState<PageViewport | null>(null);
  const [texts, setTexts] = useState<Record<number, EditorTextItemInfo[]>>({});
  const [operatorCounts, setOperatorCounts] = useState<number[]>([]);
  const [history, dispatch] = useReducer(historyReducer, {
    past: [],
    present: EMPTY_STATE,
    future: [],
  });
  const [tool, setTool] = useState<Tool>('select');
  const [selection, setSelection] = useState<Selection>(null);
  const [textEdit, setTextEdit] = useState('');
  const [draft, setDraft] = useState<EditorShapeItem | null>(null);
  const [exportProgress, setExportProgress] = useState(0);
  const [errorCode, setErrorCode] = useState<ToolErrorCode>('failed');
  const [result, setResult] = useState<{
    blob: Blob;
    name: string;
    removed: number;
    changed: number;
  } | null>(null);
  const [imageError, setImageError] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const openRef = useRef<OpenPdf | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const drawingRef = useRef<{ start: { x: number; y: number }; tool: ShapeTool } | null>(null);
  const draftRef = useRef<EditorShapeItem | null>(null);
  const [imageUrls, setImageUrls] = useState<Record<string, string>>({});
  const mountedRef = useRef(true);

  const canUndo = history.past.length > 0;
  const canRedo = history.future.length > 0;
  const selectedItem =
    selection?.kind === 'item'
      ? history.present.items.find((item) => item.id === selection.id)
      : undefined;
  const pageTexts = texts[pageNumber] ?? [];
  const removedIndexes = new Set(
    history.present.removals
      .filter((removal) => removal.page === pageNumber)
      .map((removal) => removal.index),
  );
  const existingText =
    selection?.kind === 'text'
      ? pageTexts.find((item) => item.index === selection.index && !removedIndexes.has(item.index))
      : undefined;
  const canEditExisting = operatorCounts[pageNumber - 1] === pageTexts.length;
  const unchanged = history.present.items.length === 0 && history.present.removals.length === 0;
  const hasBengaliText =
    selection?.kind === 'item' &&
    selectedItem?.type === 'text' &&
    containsBengali(selectedItem.text);
  const selectedTextUnsupported =
    selection?.kind === 'item' &&
    selectedItem?.type === 'text' &&
    hasUnsupportedPdfText(selectedItem.text);
  const hasUnsupportedText = history.present.items.some(
    (item) => item.type === 'text' && hasUnsupportedPdfText(item.text),
  );
  const replacementUnsupported = hasUnsupportedPdfText(textEdit);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      void openRef.current?.destroy();
      openRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!pdf || stage !== 'editor') return;
    let cancelled = false;
    void renderEditorPage(
      pdf,
      pageNumber,
      canvasRef.current ?? document.createElement('canvas'),
      zoom,
    )
      .then((rendered) => {
        if (cancelled || !mountedRef.current) return;
        setViewport(rendered.viewport);
      })
      .catch((error) => {
        if (cancelled || !mountedRef.current) return;
        setErrorCode(toToolError(error, 'invalidPdf').code);
        setStage('error');
      });
    return () => {
      cancelled = true;
    };
  }, [pdf, pageNumber, zoom, stage]);

  useEffect(() => {
    if (!pdf || stage !== 'editor') return;
    let cancelled = false;
    void readEditorPageInfo(pdf, pageNumber)
      .then((info) => {
        if (!cancelled && mountedRef.current) setPageInfo(info);
      })
      .catch(() => undefined);
    void readEditorTextItems(pdf, pageNumber)
      .then((items) => {
        if (!cancelled && mountedRef.current) {
          setTexts((current) => ({ ...current, [pageNumber]: items }));
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [pdf, pageNumber, stage]);

  async function openFile(nextFile: File) {
    if (nextFile.type !== 'application/pdf' && !nextFile.name.toLowerCase().endsWith('.pdf')) {
      setErrorCode('wrongType');
      setStage('error');
      return;
    }
    if (nextFile.size > 100 * 1024 * 1024) {
      setErrorCode('tooLarge');
      setStage('error');
      return;
    }

    setStage('loading');
    setFile(nextFile);
    setImageError(false);
    try {
      const nextBytes = new Uint8Array(await nextFile.arrayBuffer());
      const opened = await openPdfBytes(nextBytes);
      if (!mountedRef.current) {
        await opened.destroy();
        return;
      }
      let counts: number[] = [];
      try {
        counts = await countPageTextOperators(nextBytes);
      } catch {
        // PDF.js can still display the file, but existing-text editing is unsafe.
        counts = [];
      }
      await openRef.current?.destroy();
      openRef.current = opened;
      setPdf(opened.pdf);
      setBytes(nextBytes);
      setPageCount(opened.pdf.numPages);
      setOperatorCounts(counts);
      setTexts({});
      setPageNumber(1);
      setZoom(1.15);
      setViewport(null);
      setSelection(null);
      setTool('select');
      dispatch({ type: 'reset' });
      setStage('editor');
    } catch (error) {
      if (!mountedRef.current) return;
      setErrorCode(toToolError(error, 'invalidPdf').code);
      setStage('error');
    }
  }

  function restart() {
    void openRef.current?.destroy();
    openRef.current = null;
    for (const url of Object.values(imageUrls)) URL.revokeObjectURL(url);
    setImageUrls({});
    setPdf(null);
    setBytes(null);
    setFile(null);
    setPageCount(0);
    setPageNumber(1);
    setPageInfo(null);
    setViewport(null);
    setTexts({});
    setOperatorCounts([]);
    setSelection(null);
    setTool('select');
    setDraft(null);
    setResult(null);
    setExportProgress(0);
    setImageError(false);
    dispatch({ type: 'reset' });
    setStage('empty');
  }

  function changeZoom(delta: number) {
    setViewport(null);
    setZoom((value) => Math.min(2.5, Math.max(0.5, Number((value + delta).toFixed(2)))));
  }

  function fitWidth() {
    const container = scrollRef.current;
    if (!container || !viewport) return;
    const style = getComputedStyle(container);
    const available =
      container.clientWidth -
      Number.parseFloat(style.paddingLeft) -
      Number.parseFloat(style.paddingRight) -
      4;
    const baseWidth = viewport.width / zoom;
    if (!Number.isFinite(baseWidth) || baseWidth <= 0) return;
    setViewport(null);
    setZoom(Math.min(2.5, Math.max(0.5, Number((available / baseWidth).toFixed(2)))));
  }

  function setPage(next: number) {
    const clamped = Math.max(1, Math.min(pageCount || 1, next));
    if (clamped === pageNumber) return;
    setPageNumber(clamped);
    setSelection(null);
    setDraft(null);
    setViewport(null);
    dragRef.current = null;
    drawingRef.current = null;
  }

  function updateItem(id: string, patch: Partial<EditorItem>, commit = false) {
    const items = history.present.items.map((item) =>
      item.id === id ? ({ ...item, ...patch } as EditorItem) : item,
    );
    dispatch({ type: commit ? 'commit' : 'replace', next: { ...history.present, items } });
  }

  function removeItem(id: string) {
    dispatch({
      type: 'commit',
      next: { ...history.present, items: history.present.items.filter((item) => item.id !== id) },
    });
    setSelection(null);
  }

  function pointToPdf(clientX: number, clientY: number): { x: number; y: number } {
    const rect = pageRef.current?.getBoundingClientRect();
    if (!rect || !viewport) return { x: 0, y: 0 };
    const [x, y] = viewport.convertToPdfPoint(clientX - rect.left, clientY - rect.top);
    return { x, y };
  }

  function addTextAt(point: { x: number; y: number }) {
    const item: EditorTextItem = {
      id: newId(),
      page: pageNumber,
      type: 'text',
      x: point.x,
      y: point.y,
      width: 180,
      height: 24,
      text: t('newText'),
      fontSize: 16,
      color: '#153b3b',
      opacity: 1,
    };
    dispatch({
      type: 'commit',
      next: { ...history.present, items: [...history.present.items, item] },
    });
    setSelection({ kind: 'item', id: item.id });
    setTool('select');
  }

  function draftShape(
    toolType: ShapeTool,
    start: { x: number; y: number },
    end: { x: number; y: number },
  ): EditorShapeItem {
    const x = Math.min(start.x, end.x);
    const y = Math.min(start.y, end.y);
    const width = Math.abs(end.x - start.x);
    const height = Math.abs(end.y - start.y);
    const base = {
      id: newId(),
      page: pageNumber,
      x: toolType === 'arrow' ? start.x : x,
      y: toolType === 'arrow' ? start.y : y,
      width: toolType === 'arrow' ? end.x - start.x : width,
      height: toolType === 'arrow' ? end.y - start.y : height,
      color: toolType === 'highlight' ? '#f2b84b' : '#0f766e',
      opacity: toolType === 'highlight' ? 0.32 : 1,
      borderWidth: toolType === 'highlight' ? 0 : 2,
    } satisfies Omit<EditorItemBaseLike, 'type'>;
    return { ...base, type: toolType, points: toolType === 'draw' ? [start, end] : undefined };
  }

  function pagePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (!viewport || !pageRef.current) return;
    if (tool === 'select') {
      setSelection(null);
      return;
    }
    const point = pointToPdf(event.clientX, event.clientY);
    if (tool === 'text') {
      addTextAt(point);
      return;
    }
    drawingRef.current = { start: point, tool };
    const nextDraft = draftShape(tool, point, point);
    draftRef.current = nextDraft;
    setDraft(nextDraft);
    pageRef.current.setPointerCapture(event.pointerId);
  }

  function pagePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (drag) {
      const point = pointToPdf(event.clientX, event.clientY);
      const dx = point.x - drag.start.x;
      const dy = point.y - drag.start.y;
      if (drag.mode === 'move') {
        updateItem(drag.id, { x: drag.original.x + dx, y: drag.original.y + dy });
      } else {
        updateItem(drag.id, {
          width: Math.max(8, drag.original.width + dx),
          height: Math.max(8, drag.original.height + dy),
        });
      }
      return;
    }
    const drawing = drawingRef.current;
    if (!drawing) return;
    const point = pointToPdf(event.clientX, event.clientY);
    if (drawing.tool === 'draw') {
      const current = draftRef.current;
      if (!current) return;
      const points = [...(current.points ?? []), point];
      const xs = points.map((entry) => entry.x);
      const ys = points.map((entry) => entry.y);
      const nextDraft = {
        ...current,
        x: Math.min(...xs),
        y: Math.min(...ys),
        width: Math.max(...xs) - Math.min(...xs),
        height: Math.max(...ys) - Math.min(...ys),
        points,
      };
      draftRef.current = nextDraft;
      setDraft(nextDraft);
    } else {
      const nextDraft = draftShape(drawing.tool, drawing.start, point);
      draftRef.current = nextDraft;
      setDraft(nextDraft);
    }
  }

  function pagePointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    dragRef.current = null;
    const drawing = drawingRef.current;
    if (!drawing) return;
    drawingRef.current = null;
    const next = draftRef.current;
    draftRef.current = null;
    setDraft(null);
    pageRef.current?.releasePointerCapture?.(event.pointerId);
    if (!next) return;
    const valid =
      next.type === 'draw'
        ? (next.points?.length ?? 0) > 1
        : Math.abs(next.width) > 4 || Math.abs(next.height) > 4;
    if (!valid) return;
    const committed = { ...next, id: newId() };
    dispatch({
      type: 'commit',
      next: { ...history.present, items: [...history.present.items, committed] },
    });
    setSelection({ kind: 'item', id: committed.id });
  }

  function startMove(event: ReactPointerEvent<HTMLDivElement>, item: EditorItem) {
    if (tool !== 'select') return;
    event.stopPropagation();
    setSelection({ kind: 'item', id: item.id });
    dragRef.current = {
      mode: 'move',
      id: item.id,
      start: pointToPdf(event.clientX, event.clientY),
      original: item,
    };
    dispatch({ type: 'begin' });
    pageRef.current?.setPointerCapture(event.pointerId);
  }

  function startResize(event: ReactPointerEvent<HTMLButtonElement>, item: EditorItem) {
    event.stopPropagation();
    event.preventDefault();
    setSelection({ kind: 'item', id: item.id });
    dragRef.current = {
      mode: 'resize',
      id: item.id,
      start: pointToPdf(event.clientX, event.clientY),
      original: item,
    };
    dispatch({ type: 'begin' });
    pageRef.current?.setPointerCapture(event.pointerId);
  }

  function selectExisting(event: ReactPointerEvent<HTMLButtonElement>, item: EditorTextItemInfo) {
    if (tool !== 'select' || !canEditExisting) return;
    event.stopPropagation();
    setSelection({ kind: 'text', index: item.index });
    setTextEdit(item.text);
  }

  function replaceExisting() {
    if (!existingText) return;
    const alreadyRemoved = history.present.removals.some(
      (removal) => removal.page === pageNumber && removal.index === existingText.index,
    );
    if (alreadyRemoved) return;
    const removals: EditorRemoval[] = [
      ...history.present.removals,
      { page: pageNumber, index: existingText.index },
    ];
    let items = history.present.items;
    if (textEdit.trim()) {
      items = [
        ...items,
        {
          id: newId(),
          page: pageNumber,
          type: 'text',
          x: existingText.x,
          y: existingText.y,
          width: Math.max(24, existingText.width),
          height: existingText.fontSize,
          text: textEdit,
          fontSize: existingText.fontSize,
          color: '#153b3b',
          opacity: 1,
        },
      ];
    }
    dispatch({ type: 'commit', next: { items, removals } });
    setSelection(null);
  }

  function deleteExisting() {
    if (!existingText) return;
    if (
      history.present.removals.some(
        (removal) => removal.page === pageNumber && removal.index === existingText.index,
      )
    ) {
      return;
    }
    dispatch({
      type: 'commit',
      next: {
        ...history.present,
        removals: [...history.present.removals, { page: pageNumber, index: existingText.index }],
      },
    });
    setSelection(null);
  }

  async function addImage(fileToAdd: File) {
    if (!pageInfo) return;
    if (!['image/png', 'image/jpeg'].includes(fileToAdd.type)) {
      setImageError(true);
      return;
    }
    setImageError(false);
    try {
      const imageBytes = await fileToAdd.arrayBuffer();
      const bitmap = await createImageBitmap(new Blob([imageBytes], { type: fileToAdd.type }));
      const max = 260;
      const ratio = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
      const width = Math.max(24, bitmap.width * ratio);
      const height = Math.max(24, bitmap.height * ratio);
      bitmap.close();
      const id = newId();
      const url = URL.createObjectURL(fileToAdd);
      setImageUrls((current) => ({ ...current, [id]: url }));
      const item: EditorItem = {
        id,
        page: pageNumber,
        type: 'image',
        x: (pageInfo.width - width) / 2,
        y: (pageInfo.height - height) / 2,
        width,
        height,
        color: '#000000',
        opacity: 1,
        bytes: imageBytes,
        mime: fileToAdd.type,
        name: fileToAdd.name,
      };
      dispatch({
        type: 'commit',
        next: { ...history.present, items: [...history.present.items, item] },
      });
      setSelection({ kind: 'item', id });
      setTool('select');
    } catch {
      setImageError(true);
    }
  }

  async function exportPdf() {
    if (!bytes || !file || unchanged) return;
    setStage('exporting');
    setExportProgress(0.02);
    await new Promise<void>((resolve) => window.setTimeout(resolve, 40));
    try {
      const output = await exportPdfInWorker(bytes, history.present, (value) => {
        if (mountedRef.current) setExportProgress(Math.max(0.02, Math.min(1, value)));
      });
      if (!mountedRef.current) return;
      setResult({
        blob: new Blob([output.bytes as BlobPart], { type: 'application/pdf' }),
        name: `${safeBaseName(file.name, 'document')}-edited.pdf`,
        removed: output.removedTexts,
        changed: output.changedPages.length,
      });
      setExportProgress(1);
      setStage('done');
    } catch (error) {
      if (!mountedRef.current) return;
      setErrorCode(toToolError(error, 'failed').code);
      setStage('error');
    }
  }

  if (stage === 'empty') {
    return (
      <div>
        <FileDrop
          accept="application/pdf,.pdf"
          onFile={(nextFile) => void openFile(nextFile)}
          title={t('dropTitle')}
          hint={t('dropHint')}
          buttonLabel={t('chooseFile')}
          activeLabel={t('dropActive')}
        />
        <p className="mt-3 text-xs text-muted-foreground">{t('privacyNote')}</p>
      </div>
    );
  }

  if (stage === 'loading') {
    return (
      <div
        role="status"
        className="rounded-card border border-border bg-card p-6 text-center sm:p-10"
      >
        <span className="mx-auto block size-8 animate-spin rounded-full border-2 border-border border-t-primary" />
        <h2 className="mt-4 text-lg font-semibold text-foreground">{t('loadingTitle')}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t('loadingHint')}</p>
      </div>
    );
  }

  if (stage === 'exporting') {
    const percent = Math.round(exportProgress * 100);
    return (
      <div
        role="status"
        className="rounded-card border border-border bg-card p-6 text-center sm:p-10"
      >
        <span className="mx-auto block size-8 animate-spin rounded-full border-2 border-border border-t-primary" />
        <h2 className="mt-4 text-lg font-semibold text-foreground">{t('exportingTitle')}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t('exportingHint')}</p>
        <div className="mx-auto mt-6 h-2 w-full max-w-md overflow-hidden rounded-full bg-surface-strong">
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-300"
            style={{ width: `${percent}%` }}
          />
        </div>
        <p className="mt-2 text-xs text-muted-foreground">{percent}%</p>
      </div>
    );
  }

  if (stage === 'error') {
    return (
      <div
        role="alert"
        data-testid="editor-error"
        className="rounded-card border border-border bg-card p-6 sm:p-8"
      >
        <h2 className="text-lg font-semibold text-foreground">{t('errorTitle')}</h2>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
          {errors(errorCode)}
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          {pdf ? (
            <button
              type="button"
              onClick={() => setStage('editor')}
              className={buttonClass('primary')}
            >
              {t('backToEditor')}
            </button>
          ) : null}
          <button type="button" onClick={restart} className={buttonClass('secondary')}>
            {t('startOver')}
          </button>
        </div>
      </div>
    );
  }

  if (stage === 'done' && result) {
    return (
      <div
        role="status"
        data-testid="editor-done"
        className="rounded-card border border-border bg-card p-6 sm:p-8"
      >
        <h2 className="text-lg font-semibold text-foreground">{t('doneTitle')}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t('doneHint')}</p>
        <ul className="mt-4 grid gap-2 text-sm text-muted-foreground">
          <li>{t('doneRemoved', { count: result.removed })}</li>
          <li>{t('doneChanged', { count: result.changed })}</li>
        </ul>
        <div className="mt-5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => downloadBlob(result.blob, result.name)}
            className={buttonClass('primary')}
            data-testid="editor-download"
          >
            {t('download')}
          </button>
          <button
            type="button"
            onClick={() => setStage('editor')}
            className={buttonClass('secondary')}
          >
            {t('editMore')}
          </button>
          <button type="button" onClick={restart} className={buttonClass('secondary')}>
            {t('startOver')}
          </button>
        </div>
        <p className="mt-4 text-xs text-muted-foreground">{t('draftNote')}</p>
      </div>
    );
  }

  const toolButtons: { id: Tool; label: string; glyph: string }[] = [
    { id: 'select', label: t('tools.select'), glyph: '↖' },
    { id: 'text', label: t('tools.text'), glyph: 'T' },
    { id: 'rect', label: t('tools.rect'), glyph: '▭' },
    { id: 'ellipse', label: t('tools.ellipse'), glyph: '◯' },
    { id: 'arrow', label: t('tools.arrow'), glyph: '↗' },
    { id: 'draw', label: t('tools.draw'), glyph: '✎' },
    { id: 'highlight', label: t('tools.highlight'), glyph: '▮' },
  ];

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-1.5 rounded-card border border-border bg-card p-2">
          {toolButtons.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTool(item.id)}
              aria-pressed={tool === item.id}
              aria-label={item.label}
              title={item.label}
              data-testid={`editor-tool-${item.id}`}
              className={`inline-flex size-10 items-center justify-center rounded-control text-base font-semibold ${
                tool === item.id
                  ? 'bg-primary text-primary-foreground'
                  : 'text-foreground hover:bg-surface-strong'
              }`}
            >
              <span aria-hidden="true">{item.glyph}</span>
            </button>
          ))}
          <span className="mx-1 h-7 w-px bg-border" aria-hidden="true" />
          <button
            type="button"
            onClick={() => imageInputRef.current?.click()}
            className="inline-flex min-h-10 items-center rounded-control px-3 text-sm font-semibold text-foreground hover:bg-surface-strong"
            data-testid="editor-add-image"
          >
            {t('tools.image')}
          </button>
          <span className="mx-1 h-7 w-px bg-border" aria-hidden="true" />
          <button
            type="button"
            onClick={() => dispatch({ type: 'undo' })}
            disabled={!canUndo}
            className="inline-flex size-10 items-center justify-center rounded-control text-lg text-foreground hover:bg-surface-strong disabled:opacity-30"
            aria-label={t('undo')}
            title={t('undo')}
          >
            ↶
          </button>
          <button
            type="button"
            onClick={() => dispatch({ type: 'redo' })}
            disabled={!canRedo}
            className="inline-flex size-10 items-center justify-center rounded-control text-lg text-foreground hover:bg-surface-strong disabled:opacity-30"
            aria-label={t('redo')}
            title={t('redo')}
          >
            ↷
          </button>
          <span className="flex-1" />
          <button
            type="button"
            onClick={() => void exportPdf()}
            disabled={unchanged || hasUnsupportedText}
            className={buttonClass('primary', 'min-h-10 px-3 py-1.5')}
            data-testid="editor-export"
          >
            {t('export')}
          </button>
        </div>
        {hasUnsupportedText ? (
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            {t('unsupportedTextNote')}
          </p>
        ) : null}
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-card border border-border bg-card px-3 py-2 text-sm">
          <button
            type="button"
            onClick={() => setPage(pageNumber - 1)}
            disabled={pageNumber <= 1}
            className="inline-flex size-9 items-center justify-center rounded-control hover:bg-surface-strong disabled:opacity-30"
            aria-label={t('previousPage')}
          >
            ‹
          </button>
          <span className="text-xs text-muted-foreground">
            {t('pageOf', { page: pageNumber, count: pageCount })}
          </span>
          <button
            type="button"
            onClick={() => setPage(pageNumber + 1)}
            disabled={pageNumber >= pageCount}
            className="inline-flex size-9 items-center justify-center rounded-control hover:bg-surface-strong disabled:opacity-30"
            aria-label={t('nextPage')}
          >
            ›
          </button>
          <span className="flex-1" />
          <button
            type="button"
            onClick={() => changeZoom(-0.15)}
            className="inline-flex size-9 items-center justify-center rounded-control hover:bg-surface-strong"
            aria-label={t('zoomOut')}
          >
            −
          </button>
          <span className="min-w-14 text-center text-xs text-muted-foreground">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => changeZoom(0.15)}
            className="inline-flex size-9 items-center justify-center rounded-control hover:bg-surface-strong"
            aria-label={t('zoomIn')}
          >
            +
          </button>
          <button
            type="button"
            onClick={fitWidth}
            disabled={!viewport}
            className="inline-flex min-h-11 items-center rounded-control px-2 text-xs font-semibold text-foreground hover:bg-surface-strong disabled:opacity-40"
          >
            {t('fitWidth')}
          </button>
        </div>

        <div
          ref={scrollRef}
          className="mt-3 max-h-[70vh] overflow-auto rounded-card border border-border bg-surface p-3 sm:p-5"
        >
          {!viewport ? (
            <div className="flex min-h-80 items-center justify-center" role="status">
              <span className="size-7 animate-spin rounded-full border-2 border-border border-t-primary" />
              <span className="sr-only">{t('rendering')}</span>
            </div>
          ) : null}
          <div
            ref={pageRef}
            role="application"
            aria-label={t('canvasLabel')}
            tabIndex={0}
            onPointerDown={pagePointerDown}
            onPointerMove={pagePointerMove}
            onPointerUp={pagePointerUp}
            onPointerCancel={pagePointerUp}
            className="relative mx-auto bg-white shadow-sm"
            style={{
              width: viewport?.width ?? 1,
              height: viewport?.height ?? 1,
              cursor: tool === 'select' ? 'default' : 'crosshair',
            }}
          >
            <canvas
              ref={canvasRef}
              className="block h-full w-full touch-none select-none"
              aria-hidden="true"
            />
            {viewport
              ? pageTexts.map((item) => {
                  if (!item.text || removedIndexes.has(item.index)) return null;
                  const rect = rectInViewport(viewport, item.x, item.y, item.width, item.height);
                  return (
                    <button
                      key={`text-${item.index}`}
                      type="button"
                      aria-label={t('existingTextLabel', { text: item.text.slice(0, 60) })}
                      title={canEditExisting ? item.text : t('cannotEditText')}
                      data-existing-text={item.index}
                      onPointerDown={(event) => selectExisting(event, item)}
                      className={`absolute z-10 rounded-[2px] border border-transparent bg-transparent ${
                        canEditExisting
                          ? 'hover:border-primary/70 hover:bg-primary/10'
                          : 'cursor-default'
                      } ${selection?.kind === 'text' && selection.index === item.index ? 'border-primary bg-primary/15' : ''}`}
                      style={rect}
                    />
                  );
                })
              : null}
            {viewport
              ? history.present.items
                  .filter((item) => item.page === pageNumber)
                  .map((item) => (
                    <ItemView
                      key={item.id}
                      item={item}
                      viewport={viewport}
                      selected={selection?.kind === 'item' && selection.id === item.id}
                      imageUrl={imageUrls[item.id]}
                      onPointerDown={(event) => startMove(event, item)}
                      onResize={(event) => startResize(event, item)}
                      resizeLabel={t('resize')}
                    />
                  ))
              : null}
            {viewport && draft ? (
              <ItemView
                item={draft}
                viewport={viewport}
                selected={false}
                imageUrl={undefined}
                onPointerDown={() => undefined}
                onResize={() => undefined}
                resizeLabel={t('resize')}
                draft
              />
            ) : null}
          </div>
        </div>

        {!canEditExisting ? (
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            {t('textLayerWarning')}
          </p>
        ) : null}
      </div>

      <aside className="rounded-card border border-border bg-card p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-foreground">{t('inspector.title')}</h2>
          <button
            type="button"
            onClick={restart}
            className="text-xs font-semibold text-muted-foreground hover:text-foreground"
          >
            {t('startOver')}
          </button>
        </div>

        {selectedItem ? (
          <div className="mt-4 grid gap-4">
            <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              {t(`inspector.item_${selectedItem.type}`)}
            </p>
            {selectedItem.type === 'text' ? (
              <>
                <label className="block text-sm font-medium text-foreground">
                  {t('inspector.text')}
                  <textarea
                    value={selectedItem.text}
                    onFocus={() => dispatch({ type: 'begin' })}
                    onChange={(event) => updateItem(selectedItem.id, { text: event.target.value })}
                    rows={4}
                    dir="auto"
                    className="mt-1.5 block w-full rounded-control border border-border bg-background p-2 text-sm text-foreground outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
                  />
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block text-sm font-medium text-foreground">
                    {t('inspector.fontSize')}
                    <input
                      type="number"
                      min={6}
                      max={120}
                      value={selectedItem.fontSize}
                      onChange={(event) =>
                        updateItem(selectedItem.id, { fontSize: Number(event.target.value) }, true)
                      }
                      className="mt-1.5 block min-h-10 w-full rounded-control border border-border bg-background px-2 text-sm text-foreground"
                    />
                  </label>
                  <label className="block text-sm font-medium text-foreground">
                    {t('inspector.color')}
                    <input
                      type="color"
                      value={selectedItem.color}
                      onChange={(event) =>
                        updateItem(selectedItem.id, { color: event.target.value }, true)
                      }
                      className="mt-1.5 block h-10 w-full rounded-control border border-border bg-background p-1"
                    />
                  </label>
                </div>
                {hasBengaliText ? (
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {t('bengaliNote')}
                  </p>
                ) : null}
                {selectedTextUnsupported ? (
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {t('unsupportedTextNote')}
                  </p>
                ) : null}
              </>
            ) : null}
            {selectedItem.type === 'image' ? (
              <p className="text-sm leading-relaxed text-muted-foreground">
                {t('inspector.imageNote', { name: selectedItem.name })}
              </p>
            ) : null}
            {selectedItem.type !== 'text' && selectedItem.type !== 'image' ? (
              <div className="grid grid-cols-2 gap-3">
                <label className="block text-sm font-medium text-foreground">
                  {t('inspector.color')}
                  <input
                    type="color"
                    value={selectedItem.color}
                    onChange={(event) =>
                      updateItem(selectedItem.id, { color: event.target.value }, true)
                    }
                    className="mt-1.5 block h-10 w-full rounded-control border border-border bg-background p-1"
                  />
                </label>
                <label className="block text-sm font-medium text-foreground">
                  {t('inspector.borderWidth')}
                  <input
                    type="number"
                    min={0}
                    max={30}
                    step={0.5}
                    value={selectedItem.borderWidth}
                    onChange={(event) =>
                      updateItem(selectedItem.id, { borderWidth: Number(event.target.value) }, true)
                    }
                    className="mt-1.5 block min-h-10 w-full rounded-control border border-border bg-background px-2 text-sm text-foreground"
                  />
                </label>
                <label className="col-span-2 block text-sm font-medium text-foreground">
                  {t('inspector.opacity')}
                  <input
                    type="range"
                    min={0.05}
                    max={1}
                    step={0.05}
                    value={selectedItem.opacity}
                    onChange={(event) =>
                      updateItem(selectedItem.id, { opacity: Number(event.target.value) })
                    }
                    className="mt-1.5 block w-full accent-primary"
                  />
                </label>
              </div>
            ) : null}
            <button
              type="button"
              onClick={() => removeItem(selectedItem.id)}
              className={buttonClass('secondary', 'min-h-10 px-3 py-1.5 text-sm text-danger')}
            >
              {t('inspector.delete')}
            </button>
          </div>
        ) : existingText ? (
          <div className="mt-4 grid gap-4">
            <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              {t('inspector.existing')}
            </p>
            <p
              className="rounded-control border border-border bg-surface p-2 text-sm break-words text-foreground"
              dir="auto"
            >
              {existingText.text}
            </p>
            <label className="block text-sm font-medium text-foreground">
              {t('inspector.replacement')}
              <textarea
                value={textEdit}
                onChange={(event) => setTextEdit(event.target.value)}
                rows={3}
                dir="auto"
                className="mt-1.5 block w-full rounded-control border border-border bg-background p-2 text-sm text-foreground outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={replaceExisting}
                disabled={replacementUnsupported}
                className={buttonClass('primary', 'min-h-10 px-3 py-1.5 text-sm')}
              >
                {t('inspector.apply')}
              </button>
              <button
                type="button"
                onClick={deleteExisting}
                className={buttonClass('secondary', 'min-h-10 px-3 py-1.5 text-sm text-danger')}
              >
                {t('inspector.deleteText')}
              </button>
            </div>
            {replacementUnsupported ? (
              <p className="text-xs leading-relaxed text-muted-foreground">
                {t('unsupportedTextNote')}
              </p>
            ) : null}
          </div>
        ) : (
          <div className="mt-4">
            <p className="text-sm leading-relaxed text-muted-foreground">{t('inspector.empty')}</p>
            <ol className="mt-4 grid gap-2 text-xs leading-relaxed text-muted-foreground">
              <li>{t('inspector.hintText')}</li>
              <li>{t('inspector.hintExisting')}</li>
              <li>{t('inspector.hintExport')}</li>
            </ol>
            <p className="mt-4 text-xs text-muted-foreground">
              {t('inspector.fileInfo', {
                name: file?.name ?? '',
                pages: pageCount,
              })}
            </p>
          </div>
        )}

        {imageError ? (
          <p role="alert" className="mt-4 text-sm text-danger">
            {t('imageError')}
          </p>
        ) : null}
      </aside>

      <input
        ref={imageInputRef}
        type="file"
        accept="image/png,image/jpeg"
        aria-label={t('tools.image')}
        className="sr-only"
        onChange={(event) => {
          const picked = event.target.files?.[0];
          event.target.value = '';
          if (picked) void addImage(picked);
        }}
      />
    </div>
  );
}

function ItemView({
  item,
  viewport,
  selected,
  imageUrl,
  onPointerDown,
  onResize,
  resizeLabel,
  draft = false,
}: {
  item: EditorItem;
  viewport: PageViewport;
  selected: boolean;
  imageUrl?: string;
  onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void;
  onResize: (event: ReactPointerEvent<HTMLButtonElement>) => void;
  resizeLabel: string;
  draft?: boolean;
}) {
  const rect = rectInViewport(viewport, item.x, item.y, item.width, item.height);
  const style = {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
    opacity: item.opacity,
  } as const;

  return (
    <div
      role="group"
      tabIndex={0}
      aria-label={item.type}
      data-editor-item={item.type}
      onPointerDown={onPointerDown}
      className={`absolute z-20 touch-none select-none ${
        draft
          ? 'pointer-events-none outline outline-2 outline-primary outline-dashed'
          : selected
            ? 'outline outline-2 outline-offset-1 outline-primary'
            : 'outline outline-1 outline-transparent hover:outline-primary/50'
      }`}
      style={style}
    >
      {item.type === 'text' ? (
        <span
          className="block overflow-hidden leading-none break-words whitespace-pre-wrap"
          style={{
            color: item.color,
            fontFamily: containsBengali(item.text) ? 'var(--font-bengali)' : undefined,
            fontSize: `${item.fontSize * viewport.scale}px`,
            lineHeight: 1,
          }}
          dir="auto"
        >
          {item.text || ' '}
        </span>
      ) : null}
      {item.type === 'image' && imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={imageUrl}
          alt=""
          draggable={false}
          className="pointer-events-none h-full w-full object-fill"
        />
      ) : null}
      {item.type === 'rect' ? (
        <span
          className="pointer-events-none absolute inset-0"
          style={{
            border: `${Math.max(1, item.borderWidth * viewport.scale)}px solid ${item.color}`,
          }}
        />
      ) : null}
      {item.type === 'ellipse' ? (
        <span
          className="pointer-events-none absolute inset-0 rounded-full"
          style={{
            border: `${Math.max(1, item.borderWidth * viewport.scale)}px solid ${item.color}`,
          }}
        />
      ) : null}
      {item.type === 'highlight' ? (
        <span className="pointer-events-none absolute inset-0" style={{ background: item.color }} />
      ) : null}
      {item.type === 'arrow' ? <ArrowView item={item} viewport={viewport} /> : null}
      {item.type === 'draw' ? <FreehandView item={item} viewport={viewport} /> : null}
      {selected ? (
        <button
          type="button"
          aria-label={resizeLabel}
          onPointerDown={onResize}
          className="absolute -right-2 -bottom-2 z-30 size-4 cursor-nwse-resize rounded-full border-2 border-white bg-primary shadow"
        />
      ) : null}
    </div>
  );
}

function ArrowView({ item, viewport }: { item: EditorShapeItem; viewport: PageViewport }) {
  const start = viewport.convertToViewportPoint(item.x, item.y);
  const end = viewport.convertToViewportPoint(item.x + item.width, item.y + item.height);
  const left = Math.min(start[0], end[0]);
  const top = Math.min(start[1], end[1]);
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
      <line
        x1={start[0] - left}
        y1={start[1] - top}
        x2={end[0] - left}
        y2={end[1] - top}
        stroke={item.color}
        strokeWidth={Math.max(1, item.borderWidth * viewport.scale)}
      />
    </svg>
  );
}

function FreehandView({ item, viewport }: { item: EditorShapeItem; viewport: PageViewport }) {
  const rect = rectInViewport(viewport, item.x, item.y, item.width, item.height);
  const points = (item.points ?? [])
    .map((point) => {
      const [x, y] = viewport.convertToViewportPoint(point.x, point.y);
      return `${x - rect.left} ${y - rect.top}`;
    })
    .join(' ');
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
      <polyline
        points={points}
        fill="none"
        stroke={item.color}
        strokeWidth={Math.max(1, item.borderWidth * viewport.scale)}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function rectInViewport(
  viewport: PageViewport,
  x: number,
  y: number,
  width: number,
  height: number,
): { left: number; top: number; width: number; height: number } {
  const [x1, y1] = viewport.convertToViewportPoint(x, y);
  const [x2, y2] = viewport.convertToViewportPoint(x + width, y + height);
  return {
    left: Math.min(x1, x2),
    top: Math.min(y1, y2),
    width: Math.abs(x2 - x1),
    height: Math.abs(y2 - y1),
  };
}

type EditorItemBaseLike = {
  id: string;
  page: number;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  opacity: number;
  borderWidth: number;
};

function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `item-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
