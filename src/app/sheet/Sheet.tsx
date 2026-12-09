import React from 'react';
import {
  AlertTriangle, ArrowLeft, Check, ChevronDown, CloudOff, Copy, FilePlus2, FileDown, ImagePlus, LayoutGrid, LoaderCircle, Maximize,
  Minus, Pencil, Plus, Redo2, RotateCw, Rows3, Settings2, Star, Sticker, Trash2, Undo2, Upload, X
} from 'lucide-react';
import { uploadReferenceAsset } from '../api';
import { Tip } from '../components';
import { SafeImg } from '../SafeImg';
import { cn } from '../format';
import type { ConfirmAction, PromptText } from '../useConfirmation';
import type { ShowToast } from '../toast';
import { fileProblem } from '../whiteboard/board';
import {
  arrangeInGrid, aspectOf, clampToPage, defaultSettings, duplicateItem, fitInside, formatLength, gridFor, gridPresets, maxItems, maxPages,
  minDpi, outsideSafe, packItems, pageSize, papers, placeNew, presetOf, printDpi, removePage, resizeTo, rotateItem, safeArea,
  sharpWidth, sheetFileName, snapBox,
  type LengthUnit, type PaperId, type SheetImage, type SheetItem, type SheetSettings
} from './layout.js';
import { downloadPdf, ExportProblem, makeSheetPdf } from './exportPdf';
import { SheetPicker } from './SheetPicker';
import {
  allFavorites, imageFromAsset, newItemId, rememberedSheet, rememberedUnit, rememberSheet, rememberUnit, SheetConflict, sheetApi,
  summaryOf, type SheetPayload, type SheetSummary, type StoredSheet
} from './store';

export type SheetProps = {
  onClose: () => void;
  confirmAction: ConfirmAction;
  promptText: PromptText;
  showToast: ShowToast;
  /** Bumped each time the studio asks to bring every favourite onto the sheet. */
  favoritesRequest?: number;
};

/**
 * The sticker sheet: real pages (A4 by default, four to a page) where
 * pictures are placed, sized in centimetres, turned and copied, then
 * exported as one print-ready PDF for the print shop. Kept on the server
 * (server/sheets.js), so a reload or another device shows the same layout.
 */
export function Sheet(props: SheetProps) {
  const { showToast, confirmAction, promptText } = props;
  const [sheets, setSheets] = React.useState<SheetSummary[]>([]);
  const [sheet, setSheet] = React.useState<StoredSheet | null>(null);
  const [loadError, setLoadError] = React.useState('');
  const [attempt, setAttempt] = React.useState(0);
  const flushRef = React.useRef<(() => Promise<void>) | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    setLoadError('');
    (async () => {
      try {
        let list = await sheetApi.list();
        let target = list.find((item) => item.id === rememberedSheet()) || list[0];
        if (!target) {
          const created = await sheetApi.create('Sticker sheet');
          list = [summaryOf(created)];
          target = list[0];
        }
        const loaded = await sheetApi.get(target.id);
        if (cancelled) return;
        setSheets(list);
        setSheet(loaded);
        rememberSheet(loaded.id);
      } catch (error) {
        if (!cancelled) setLoadError(error instanceof Error ? error.message : 'Couldn’t open the sticker sheet.');
      }
    })();
    return () => { cancelled = true; };
  }, [attempt]);

  const switchTo = React.useCallback(async (id: string) => {
    if (id === sheet?.id) return;
    await flushRef.current?.().catch(() => null);
    try {
      const loaded = await sheetApi.get(id);
      setSheet(loaded);
      rememberSheet(loaded.id);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Couldn’t open that sheet', 'error');
      setSheets(await sheetApi.list().catch(() => sheets));
    }
  }, [sheet?.id, sheets, showToast]);

  const createNew = React.useCallback(async () => {
    const name = await promptText({ title: 'New sticker sheet', label: 'Sheet name', initialValue: `Sheet ${sheets.length + 1}`, action: 'Create' });
    if (!name) return;
    await flushRef.current?.().catch(() => null);
    try {
      const created = await sheetApi.create(name);
      setSheets((current) => [summaryOf(created), ...current]);
      setSheet(created);
      rememberSheet(created.id);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Couldn’t make a new sheet', 'error');
    }
  }, [sheets.length, promptText, showToast]);

  const removeCurrent = React.useCallback(async () => {
    if (!sheet) return;
    const ok = await confirmAction({
      title: `Delete “${sheet.name}”?`,
      description: 'The sheet and its layout go for good. Its pictures stay in your gallery.',
      action: 'Delete sheet',
      destructive: true,
      irreversible: true
    });
    if (!ok) return;
    try {
      flushRef.current = null;
      await sheetApi.remove(sheet.id);
      const rest = sheets.filter((item) => item.id !== sheet.id);
      const next = rest.length ? await sheetApi.get(rest[0].id) : await sheetApi.create('Sticker sheet');
      setSheets(rest.length ? rest : [summaryOf(next)]);
      setSheet(next);
      rememberSheet(next.id);
      showToast('Sheet deleted', 'removed');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Couldn’t delete the sheet', 'error');
    }
  }, [sheet, sheets, confirmAction, showToast]);

  const close = React.useCallback(async () => {
    await flushRef.current?.().catch(() => null);
    props.onClose();
  }, [props]);

  return (
    <div className="sh-root" role="dialog" aria-modal="true" aria-label="Sticker sheet" data-sheet>
      {sheet ? (
        <Editor
          key={sheet.id}
          {...props}
          initial={sheet}
          sheets={sheets}
          onRenamed={(id, name) => setSheets((current) => current.map((item) => item.id === id ? { ...item, name } : item))}
          onSaved={(saved) => setSheets((current) => current.map((item) => item.id === saved.id ? summaryOf(saved) : item))}
          onSwitch={switchTo}
          onCreate={createNew}
          onDelete={removeCurrent}
          onClose={close}
          flushRef={flushRef}
        />
      ) : (
        <div className="wb-loading">
          {loadError ? (
            <div className="wb-empty-card" role="alert">
              <CloudOff size={20} />
              <h2>The sticker sheet didn’t open</h2>
              <p>{loadError}</p>
              <div className="wb-empty-actions">
                <button type="button" className="btn is-primary" onClick={() => setAttempt((value) => value + 1)}>Try again</button>
                <button type="button" className="btn" onClick={props.onClose}>Back to the gallery</button>
              </div>
            </div>
          ) : <LoaderCircle className="wb-spin" size={22} aria-label="Opening the sticker sheet" />}
        </div>
      )}
    </div>
  );
}

type SaveState = 'saved' | 'saving' | 'offline';
type Doc = SheetPayload;
type EditorProps = SheetProps & {
  initial: StoredSheet;
  sheets: SheetSummary[];
  onRenamed: (id: string, name: string) => void;
  onSaved: (sheet: StoredSheet) => void;
  onSwitch: (id: string) => void;
  onCreate: () => void;
  onDelete: () => void;
  flushRef: React.MutableRefObject<(() => Promise<void>) | null>;
};
type Guides = { page: number; x: number | null; y: number | null } | null;
type Drag =
  | { kind: 'move'; pointerId: number; startX: number; startY: number; moved: boolean; ids: string[]; origin: Map<string, SheetItem>; grabX: number; grabY: number; lead: string }
  | { kind: 'resize'; pointerId: number; id: string; anchorX: number; anchorY: number; corner: string; origin: SheetItem; moved: boolean };

// The studio's last "send favorites to the sheet", so switching sheets doesn't add them again.
let handledFavorites = 0;
const docOf = (sheet: StoredSheet): Doc => ({ name: sheet.name, settings: { ...defaultSettings, ...sheet.settings }, pageCount: sheet.pageCount || 1, items: sheet.items || [] });
const minZoom = 0.6;
const maxZoom = 8;
const isTyping = (target: EventTarget | null) => target instanceof HTMLElement && Boolean(target.closest('input, textarea, select, [contenteditable="true"]'));
const shortName = (name = '') => (name.length > 48 ? `${name.slice(0, 47).trimEnd()}…` : name) || 'Sticker';
const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
const longest = (item: SheetItem) => Math.max(item.w, item.h);
const toUnit = (mm: number, unit: LengthUnit) => (unit === 'cm' ? Math.round(mm) / 10 : Math.round(mm * 10) / 10);
const fromUnit = (value: number, unit: LengthUnit) => (unit === 'cm' ? value * 10 : value);

/** A picture scaled to the same size on every side its rotation lands it, for the screen as for the PDF. */
function artStyle(item: SheetItem, scale: number, bleed: number): React.CSSProperties {
  const grow = bleed ? Math.max((item.w + 2 * bleed) / item.w, (item.h + 2 * bleed) / item.h) : 1;
  const quarter = item.rotation % 180 !== 0;
  const w = (quarter ? item.h : item.w) * grow * scale;
  const h = (quarter ? item.w : item.h) * grow * scale;
  return { width: w, height: h, left: `calc(50% - ${w / 2}px)`, top: `calc(50% - ${h / 2}px)`, transform: item.rotation ? `rotate(${item.rotation}deg)` : undefined };
}

function Editor({ initial, sheets, onClose, onRenamed, onSaved, onSwitch, onCreate, onDelete, flushRef, confirmAction, promptText, showToast, favoritesRequest = 0 }: EditorProps) {
  const [doc, setDoc] = React.useState<Doc>(() => docOf(initial));
  const [selected, setSelected] = React.useState<Set<string>>(new Set());
  const [saveState, setSaveState] = React.useState<SaveState>('saved');
  const [unit, setUnitState] = React.useState<LengthUnit>(rememberedUnit);
  const [scale, setScale] = React.useState(2);
  const [fitScale, setFitScale] = React.useState(2);
  const [guides, setGuides] = React.useState<Guides>(null);
  const [pickerOpen, setPickerOpen] = React.useState(false);
  const [menuOpen, setMenuOpen] = React.useState(false);
  const [panelOpen, setPanelOpen] = React.useState(false);
  const [exporting, setExporting] = React.useState<number | null>(null);
  const [uploading, setUploading] = React.useState(0);
  const [dropping, setDropping] = React.useState(false);
  const [currentPage, setCurrentPage] = React.useState(0);
  const [copies, setCopies] = React.useState(1);
  const [, setHistoryTick] = React.useState(0);
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const backRef = React.useRef<HTMLButtonElement>(null);
  // Opening the sheet moves the keyboard into it, so Tab starts here and not behind it.
  React.useEffect(() => { backRef.current?.focus({ preventScroll: true }); }, []);
  const fileRef = React.useRef<HTMLInputElement>(null);
  const pageRefs = React.useRef<(HTMLDivElement | null)[]>([]);
  const dragRef = React.useRef<Drag | null>(null);
  const exportAbort = React.useRef<AbortController | null>(null);
  const docRef = React.useRef(doc);
  docRef.current = doc;
  const fittedRef = React.useRef(false);
  const { settings, items, pageCount } = doc;
  const size = pageSize(settings);
  const area = safeArea(settings);

  // ---- Undo: a snapshot before each change; a drag is one step.
  const past = React.useRef<Doc[]>([]);
  const future = React.useRef<Doc[]>([]);
  const record = React.useCallback((before: Doc) => {
    past.current = [...past.current.slice(-79), before];
    future.current = [];
    setHistoryTick((value) => value + 1);
  }, []);
  const change = React.useCallback((update: (current: Doc) => Doc) => {
    const before = docRef.current;
    const next = update(before);
    if (next === before) return;
    record(before);
    docRef.current = next;
    setDoc(next);
  }, [record]);
  const undo = React.useCallback(() => {
    const previous = past.current.pop();
    if (!previous) return;
    future.current.push(docRef.current);
    docRef.current = previous;
    setDoc(previous);
    setHistoryTick((value) => value + 1);
  }, []);
  const redo = React.useCallback(() => {
    const next = future.current.pop();
    if (!next) return;
    past.current.push(docRef.current);
    docRef.current = next;
    setDoc(next);
    setHistoryTick((value) => value + 1);
  }, []);

  // ---- Saving: debounced, one at a time, never an older copy over a newer one.
  const revisionRef = React.useRef(initial.revision);
  const savedTextRef = React.useRef(JSON.stringify(docOf(initial)));
  const mountedRef = React.useRef(true);
  React.useEffect(() => () => { mountedRef.current = false; exportAbort.current?.abort(); }, []);
  const saving = React.useRef<Promise<void> | null>(null);
  const again = React.useRef(false);
  const timer = React.useRef(0);
  const retryTimer = React.useRef(0);
  const saveNow = React.useCallback(async ({ keepalive = false } = {}): Promise<void> => {
    window.clearTimeout(timer.current);
    if (saving.current) { again.current = true; return saving.current; }
    const payload = docRef.current;
    const text = JSON.stringify(payload);
    if (text === savedTextRef.current) { if (mountedRef.current) setSaveState('saved'); return; }
    if (mountedRef.current) setSaveState('saving');
    const run = (async () => {
      try {
        const saved = await sheetApi.save(initial.id, payload, revisionRef.current, { keepalive });
        revisionRef.current = saved.revision;
        savedTextRef.current = text;
        if (mountedRef.current) { setSaveState('saved'); onSaved(saved); }
      } catch (error) {
        if (error instanceof SheetConflict) {
          if (mountedRef.current) {
            const latest = docOf(error.sheet);
            revisionRef.current = error.sheet.revision;
            savedTextRef.current = JSON.stringify(latest);
            docRef.current = latest;
            setDoc(latest);
            setSaveState('saved');
            showToast('This sheet changed on another device. Showing the latest version.', 'warning');
          }
          return;
        }
        if (mountedRef.current) {
          setSaveState('offline');
          window.clearTimeout(retryTimer.current);
          retryTimer.current = window.setTimeout(() => { void saveNow(); }, 4000);
        }
      } finally {
        saving.current = null;
      }
    })();
    saving.current = run;
    await run;
    if (again.current) { again.current = false; await saveNow({ keepalive }); }
  }, [initial.id, onSaved, showToast]);
  React.useEffect(() => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => { void saveNow(); }, 600);
  }, [doc, saveNow]);
  React.useEffect(() => {
    flushRef.current = () => saveNow({ keepalive: true });
    const onHide = () => { if (document.visibilityState === 'hidden') void saveNow({ keepalive: true }); };
    const onUnload = () => { void saveNow({ keepalive: true }); };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onUnload);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onUnload);
      window.clearTimeout(timer.current);
      window.clearTimeout(retryTimer.current);
    };
  }, [flushRef, saveNow]);

  // ---- Zoom: "fit" shows one whole page in the space there is.
  const measureFit = React.useCallback(() => {
    const stage = scrollRef.current;
    if (!stage) return 2;
    // The room between the panels: the stage's own padding keeps them clear.
    const style = getComputedStyle(stage);
    const width = stage.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - 32;
    const height = stage.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom) - 70;
    // Narrow screens fit the width and scroll down; the inspector sheet would otherwise shrink the page.
    const narrow = window.innerWidth <= 900;
    const fit = Math.min(width / size.w, narrow ? Infinity : height / size.h);
    return Math.max(minZoom, Math.min(maxZoom, Math.round(fit * 100) / 100));
  }, [size.w, size.h]);
  React.useLayoutEffect(() => {
    const update = () => {
      const fit = measureFit();
      setFitScale(fit);
      if (!fittedRef.current) { fittedRef.current = true; setScale(fit); }
    };
    update();
    const observer = new ResizeObserver(update);
    if (scrollRef.current) observer.observe(scrollRef.current);
    return () => observer.disconnect();
  }, [measureFit]);
  // A new paper size or orientation refits.
  React.useEffect(() => { setScale(measureFit()); }, [settings.paper, settings.orientation]); // eslint-disable-line react-hooks/exhaustive-deps
  const zoomBy = (factor: number) => setScale((value) => Math.max(minZoom, Math.min(maxZoom, Math.round(value * factor * 100) / 100)));

  // Which page is in view, for the thumbnails.
  React.useEffect(() => {
    const root = scrollRef.current;
    if (!root) return;
    const observer = new IntersectionObserver((entries) => {
      const best = entries.filter((entry) => entry.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (best) setCurrentPage(Number((best.target as HTMLElement).dataset.page || 0));
    }, { root, threshold: [0.25, 0.5, 0.75] });
    pageRefs.current.slice(0, pageCount).forEach((node) => node && observer.observe(node));
    return () => observer.disconnect();
  }, [pageCount, scale]);
  const goToPage = (index: number) => pageRefs.current[index]?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });

  const setUnit = (next: LengthUnit) => { setUnitState(next); rememberUnit(next); };

  // ---- Adding pictures.
  const addImages = React.useCallback((images: SheetImage[], { skipPresent = false, label = '' } = {}) => {
    const present = new Set(docRef.current.items.map((item) => item.image.url));
    const wanted = skipPresent ? images.filter((image) => !present.has(image.url)) : images;
    if (!wanted.length) {
      showToast(skipPresent && images.length ? 'They’re all on the sheet already' : 'Nothing to add', 'default');
      return;
    }
    const room = maxItems - docRef.current.items.length;
    if (room <= 0) { showToast(`A sheet holds up to ${maxItems} stickers.`, 'warning'); return; }
    let added: string[] = [];
    change((current) => {
      const placed = placeNew(current.items, wanted.slice(0, room), current.settings, current.pageCount, newItemId);
      const before = new Set(current.items.map((item) => item.id));
      added = placed.items.filter((item) => !before.has(item.id)).map((item) => item.id);
      return { ...current, items: placed.items, pageCount: placed.pageCount };
    });
    setSelected(new Set(added));
    const firstPage = docRef.current.items.find((item) => item.id === added[0])?.page;
    if (firstPage !== undefined) window.requestAnimationFrame(() => goToPage(firstPage));
    const short = wanted.length - added.length;
    showToast(short > 0 ? `${plural(added.length, 'sticker')} added. ${short} didn’t fit (the sheet is full).` : label || (added.length === 1 ? 'Sticker added' : `${added.length} stickers added`), short > 0 ? 'warning' : 'success');
  }, [change, showToast]); // eslint-disable-line react-hooks/exhaustive-deps

  const addFavorites = React.useCallback(async () => {
    try {
      const favorites = await allFavorites();
      if (!favorites.length) { showToast('No favorites yet. Star pictures in the gallery first.', 'default'); return; }
      addImages(favorites, { skipPresent: true, label: '' });
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Couldn’t load your favorites', 'error');
    }
  }, [addImages, showToast]);
  React.useEffect(() => {
    if (!favoritesRequest || handledFavorites === favoritesRequest) return;
    handledFavorites = favoritesRequest;
    void addFavorites();
  }, [favoritesRequest, addFavorites]);

  const uploadFiles = React.useCallback(async (files: File[]) => {
    const problems = files.map(fileProblem).filter(Boolean);
    const good = files.filter((file) => !fileProblem(file));
    if (problems.length) showToast(problems.length === 1 ? problems[0] : `${problems.length} files were skipped: only PNG, JPEG or WebP images up to 25 MB.`, 'warning');
    if (!good.length) return;
    setUploading((value) => value + good.length);
    const images: SheetImage[] = [];
    let failed = 0;
    let next = 0;
    await Promise.all(Array.from({ length: Math.min(3, good.length) }, async () => {
      while (next < good.length) {
        const file = good[next++];
        try {
          const image = imageFromAsset(await uploadReferenceAsset(file));
          if (image) images.push(image);
        } catch {
          failed += 1;
        } finally {
          if (mountedRef.current) setUploading((value) => Math.max(0, value - 1));
        }
      }
    }));
    if (!mountedRef.current) return;
    if (failed) showToast(`${plural(failed, 'upload')} failed. Try ${failed === 1 ? 'it' : 'them'} again.`, 'error');
    if (images.length) addImages(images);
  }, [addImages, showToast]);

  // ---- Changing stickers.
  const selectedItems = items.filter((item) => selected.has(item.id));
  const single = selectedItems.length === 1 ? selectedItems[0] : null;
  const updateItems = (ids: Set<string> | string[], update: (item: SheetItem, settings: SheetSettings) => SheetItem) => {
    const wanted = ids instanceof Set ? ids : new Set(ids);
    change((current) => ({ ...current, items: current.items.map((item) => (wanted.has(item.id) ? update(item, current.settings) : item)) }));
  };
  const removeSelected = () => {
    if (!selected.size) return;
    const count = selected.size;
    change((current) => ({ ...current, items: current.items.filter((item) => !selected.has(item.id)) }));
    setSelected(new Set());
    showToast(count === 1 ? 'Sticker removed' : `${count} stickers removed`, 'removed');
  };
  const rotateSelected = () => updateItems(selected, (item, current) => rotateItem(item, current));
  const duplicateSelected = (count: number) => {
    if (!selectedItems.length) return;
    const wanted = Math.max(1, Math.min(200, Math.round(count) || 1));
    let made: string[] = [];
    change((current) => {
      let state = { items: current.items, pageCount: current.pageCount };
      for (const item of current.items.filter((entry) => selected.has(entry.id))) state = duplicateItem(state.items, current.settings, state.pageCount, item, wanted, newItemId);
      const before = new Set(current.items.map((entry) => entry.id));
      made = state.items.filter((entry) => !before.has(entry.id)).map((entry) => entry.id);
      return { ...current, ...state };
    });
    if (made.length) showToast(made.length === 1 ? 'Copy added' : `${made.length} copies added`, 'success');
    else showToast(`The sheet is full (${maxPages} pages).`, 'warning');
  };
  const sizeSelected = (mm: number, side: 'w' | 'h') => {
    if (!Number.isFinite(mm) || mm <= 0) return;
    updateItems(selected, (item, current) => {
      const width = side === 'w' ? mm : mm * aspectOf(item.image, item.rotation);
      return clampToPage(resizeTo(item, width, current), current);
    });
  };
  /** Every sticker the same size on its longest side, then laid out again so nothing overlaps. */
  const sizeAll = (mm: number) => {
    if (!Number.isFinite(mm) || mm <= 0) return;
    const before = docRef.current.pageCount;
    change((current) => {
      const sized = current.items.map((item) => {
        const aspect = aspectOf(item.image, item.rotation);
        return resizeTo(item, aspect >= 1 ? mm : mm * aspect, current.settings);
      });
      const packed = packItems(sized, current.settings);
      return { ...current, items: packed.items, pageCount: Math.max(packed.pageCount, 1) };
    });
    const after = docRef.current.pageCount;
    showToast(`All stickers are ${formatLength(mm, unit)} on their longest side${after !== before ? `, now on ${plural(after, 'page')}` : ''}. ⌘Z undoes it.`, 'success');
  };
  const sharpen = (item: SheetItem) => updateItems([item.id], (entry, current) => clampToPage(resizeTo(entry, Math.floor(sharpWidth(entry)), current), current));

  // ---- Page setup.
  const setSettings = (patch: Partial<SheetSettings>) => change((current) => {
    const next = { ...current.settings, ...patch };
    // A paper change keeps every sticker on its page and no bigger than it.
    const itemsNext = patch.paper || patch.orientation || patch.margin !== undefined
      ? current.items.map((item) => clampToPage(fitInside(item, next), next))
      : current.items;
    return { ...current, settings: next, items: itemsNext };
  });
  const applyPreset = (preset: string) => {
    const grid = gridFor(preset, settings.orientation);
    change((current) => {
      const next = { ...current.settings, ...grid };
      if (!current.items.length) return { ...current, settings: next };
      const placed = arrangeInGrid(current.items, next);
      return { ...current, settings: next, items: placed.items, pageCount: placed.pageCount };
    });
    if (items.length) showToast(`Laid out ${gridPresets.find((entry) => entry.id === preset)?.count || preset} per page. ⌘Z undoes it.`, 'success');
  };
  const setOrientation = (orientation: SheetSettings['orientation']) => {
    if (orientation === settings.orientation) return;
    const preset = presetOf(settings);
    setSettings({ orientation, ...(preset !== 'custom' ? gridFor(preset, orientation) : { columns: settings.rows, rows: settings.columns }) });
  };
  const arrangeGrid = () => change((current) => {
    const placed = arrangeInGrid(current.items, current.settings);
    return { ...current, items: placed.items, pageCount: placed.pageCount };
  });
  const tidyUp = () => change((current) => {
    const packed = packItems(current.items, current.settings);
    return { ...current, items: packed.items, pageCount: packed.pageCount };
  });
  const addPage = () => {
    if (pageCount >= maxPages) { showToast(`A sheet has up to ${maxPages} pages.`, 'warning'); return; }
    change((current) => ({ ...current, pageCount: current.pageCount + 1 }));
    window.requestAnimationFrame(() => goToPage(pageCount));
  };
  const deletePage = async (index: number) => {
    const on = items.filter((item) => item.page === index).length;
    if (on) {
      const ok = await confirmAction({ title: `Remove page ${index + 1}?`, description: `Its ${plural(on, 'sticker')} go too. ⌘Z brings them back.`, action: 'Remove page', destructive: true });
      if (!ok) return;
    }
    change((current) => ({ ...current, ...removePage(current.items, current.pageCount, index) }));
    setSelected(new Set());
  };

  const rename = async () => {
    setMenuOpen(false);
    const name = await promptText({ title: 'Rename sheet', label: 'Sheet name', initialValue: doc.name, action: 'Rename' });
    const clean = name?.replace(/\s+/g, ' ').trim().slice(0, 60);
    if (!clean || clean === doc.name) return;
    change((current) => ({ ...current, name: clean }));
    onRenamed(initial.id, clean);
  };

  // ---- Export.
  const soft = items.filter((item) => printDpi(item, settings.bleed) > 0 && printDpi(item, settings.bleed) < minDpi);
  const inMargin = outsideSafe(items, settings);
  const exportingRef = React.useRef(false);
  const exportPdf = async () => {
    // A double click, or Export pressed again while the first is asking or building, runs it once.
    if (exportingRef.current) return;
    exportingRef.current = true;
    try { await runExport(); } finally { exportingRef.current = false; }
  };
  const runExport = async () => {
    if (!items.length) { showToast('Add pictures to the sheet first.', 'default'); return; }
    if (soft.length) {
      const ok = await confirmAction({
        title: `${plural(soft.length, 'sticker')} will print soft`,
        description: `${soft.length === 1 ? 'It is' : 'They are'} under ${minDpi} dpi at ${soft.length === 1 ? 'its' : 'their'} size, so the print may look blurry. Make ${soft.length === 1 ? 'it' : 'them'} smaller for a sharp print, or export anyway.`,
        action: 'Export anyway'
      });
      if (!ok) return;
    }
    await saveNow().catch(() => null);
    const controller = new AbortController();
    exportAbort.current = controller;
    setExporting(0);
    try {
      const current = docRef.current;
      const bytes = await makeSheetPdf(current, { title: current.name, onProgress: (fraction) => { if (mountedRef.current) setExporting(fraction); }, signal: controller.signal });
      if (!mountedRef.current) return;
      const fileName = sheetFileName();
      downloadPdf(bytes, fileName);
      showToast(`${fileName} is in your downloads · ${plural(current.pageCount, 'page')}, ${plural(current.items.length, 'sticker')}`, 'success');
    } catch (error) {
      if ((error as Error)?.name === 'AbortError' || !mountedRef.current) return;
      if (error instanceof ExportProblem && error.url) {
        const gone = docRef.current.items.filter((item) => item.image.url === error.url).map((item) => item.id);
        setSelected(new Set(gone));
        const page = docRef.current.items.find((item) => item.image.url === error.url)?.page;
        if (page !== undefined) goToPage(page);
        showToast(`${error.message} It’s selected: remove it, then export again.`, 'error');
      } else {
        showToast(error instanceof Error ? error.message : 'The PDF couldn’t be made.', 'error');
      }
    } finally {
      exportAbort.current = null;
      if (mountedRef.current) setExporting(null);
    }
  };

  // ---- Dragging and resizing.
  const pageAt = (clientX: number, clientY: number, fallback: number) => {
    let best = fallback;
    let distance = Infinity;
    pageRefs.current.slice(0, docRef.current.pageCount).forEach((node, index) => {
      if (!node) return;
      const rect = node.getBoundingClientRect();
      const dx = clientX < rect.left ? rect.left - clientX : clientX > rect.right ? clientX - rect.right : 0;
      const dy = clientY < rect.top ? rect.top - clientY : clientY > rect.bottom ? clientY - rect.bottom : 0;
      const d = dx * dx + dy * dy;
      if (d < distance) { distance = d; best = index; }
    });
    return best;
  };
  const pointMm = (page: number, clientX: number, clientY: number) => {
    const rect = pageRefs.current[page]?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return { x: (clientX - rect.left) / scale, y: (clientY - rect.top) / scale };
  };

  const onItemPointerDown = (event: React.PointerEvent, item: SheetItem) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    let ids: string[];
    if (event.shiftKey || event.metaKey || event.ctrlKey) {
      const next = new Set(selected);
      if (next.has(item.id)) next.delete(item.id); else next.add(item.id);
      setSelected(next);
      if (!next.has(item.id)) return;
      ids = [...next];
    } else {
      ids = selected.has(item.id) ? [...selected] : [item.id];
      if (!selected.has(item.id)) setSelected(new Set([item.id]));
    }
    const at = pointMm(item.page, event.clientX, event.clientY);
    try { (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId); } catch { /* a pointer the browser no longer tracks: the layout still follows it */ }
    dragRef.current = {
      kind: 'move', pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, moved: false, ids,
      origin: new Map(docRef.current.items.filter((entry) => ids.includes(entry.id)).map((entry) => [entry.id, entry])),
      grabX: at.x - item.x, grabY: at.y - item.y, lead: item.id
    };
  };
  const onHandlePointerDown = (event: React.PointerEvent, item: SheetItem, corner: string) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    try { (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId); } catch { /* a pointer the browser no longer tracks: the layout still follows it */ }
    const anchorX = corner.includes('w') ? item.x + item.w : item.x;
    const anchorY = corner.includes('n') ? item.y + item.h : item.y;
    dragRef.current = { kind: 'resize', pointerId: event.pointerId, id: item.id, anchorX, anchorY, corner, origin: item, moved: false };
  };
  const onPointerMove = (event: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const current = docRef.current;
    if (drag.kind === 'move') {
      if (!drag.moved) {
        if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 3) return;
        drag.moved = true;
        record(current);
      }
      const lead = drag.origin.get(drag.lead)!;
      const page = drag.ids.length === 1 ? pageAt(event.clientX, event.clientY, lead.page) : lead.page;
      const at = pointMm(page, event.clientX, event.clientY);
      let x = at.x - drag.grabX;
      let y = at.y - drag.grabY;
      let guide: Guides = null;
      if (!event.altKey) {
        const others = current.items.filter((entry) => entry.page === page && !drag.ids.includes(entry.id));
        const snapped = snapBox({ x, y, w: lead.w, h: lead.h }, current.settings, others, 6 / scale + 0.5);
        x = snapped.x;
        y = snapped.y;
        guide = { page, x: snapped.guideX, y: snapped.guideY };
      }
      const dx = x - lead.x;
      const dy = y - lead.y;
      const next = current.items.map((entry) => {
        const origin = drag.origin.get(entry.id);
        if (!origin) return entry;
        const moved = clampToPage({ ...origin, x: origin.x + dx, y: origin.y + dy, page: drag.ids.length === 1 ? page : origin.page }, current.settings);
        return moved;
      });
      docRef.current = { ...current, items: next };
      setDoc(docRef.current);
      setGuides(guide);
    } else {
      if (!drag.moved) { drag.moved = true; record(current); }
      const item = drag.origin;
      const at = pointMm(item.page, event.clientX, event.clientY);
      const aspect = aspectOf(item.image, item.rotation);
      const page = pageSize(current.settings);
      const maxW = Math.min(drag.corner.includes('w') ? drag.anchorX : page.w - drag.anchorX, (drag.corner.includes('n') ? drag.anchorY : page.h - drag.anchorY) * aspect);
      const wanted = Math.max(Math.abs(at.x - drag.anchorX), Math.abs(at.y - drag.anchorY) * aspect);
      // Whole millimetres while dragging (tenths with Alt): sizes people can say out loud.
      const w = Math.max(5, Math.min(maxW, event.altKey ? Math.round(wanted * 10) / 10 : Math.round(wanted)));
      const h = Math.round((w / aspect) * 10) / 10;
      const x = drag.corner.includes('w') ? drag.anchorX - w : drag.anchorX;
      const y = drag.corner.includes('n') ? drag.anchorY - h : drag.anchorY;
      docRef.current = { ...current, items: current.items.map((entry) => (entry.id === item.id ? { ...entry, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, w, h } : entry)) };
      setDoc(docRef.current);
    }
  };
  const onPointerUp = (event: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setGuides(null);
  };

  // ---- Keyboard.
  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || isTyping(event.target) || document.querySelector('[role="alertdialog"], [role="dialog"]:not([data-sheet])')) return;
      const mod = event.metaKey || event.ctrlKey;
      const key = event.key.toLowerCase();
      if (mod && key === 'z') { event.preventDefault(); if (event.shiftKey) redo(); else undo(); return; }
      if (mod && key === 'y') { event.preventDefault(); redo(); return; }
      if (mod && key === 'a') { event.preventDefault(); setSelected(new Set(docRef.current.items.map((item) => item.id))); return; }
      if (event.key === 'Escape') {
        event.preventDefault();
        if (menuOpen) setMenuOpen(false);
        else if (panelOpen) setPanelOpen(false);
        else if (selected.size) setSelected(new Set());
        else void onClose();
        return;
      }
      if (!selected.size) return;
      if (event.key === 'Delete' || event.key === 'Backspace') { event.preventDefault(); removeSelected(); return; }
      if (mod && key === 'd') { event.preventDefault(); duplicateSelected(1); return; }
      if (!mod && key === 'r') { event.preventDefault(); rotateSelected(); return; }
      const step = event.shiftKey ? 10 : event.altKey ? 0.1 : 1;
      const move = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[event.key];
      if (move) {
        event.preventDefault();
        updateItems(selected, (item, current) => clampToPage({ ...item, x: Math.round((item.x + move[0]) * 10) / 10, y: Math.round((item.y + move[1]) * 10) / 10 }, current));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  // Files dropped from the computer.
  const onDragOver = (event: React.DragEvent) => {
    if (![...event.dataTransfer.types].includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    setDropping(true);
  };
  const onDrop = (event: React.DragEvent) => {
    setDropping(false);
    const files = [...event.dataTransfer.files];
    if (!files.length) return;
    event.preventDefault();
    void uploadFiles(files);
  };

  const preset = presetOf(settings);
  const summary = `${plural(pageCount, 'page')} · ${plural(items.length, 'sticker')}`;
  const pages = Array.from({ length: pageCount }, (_, index) => index);

  const settingsPanel = (
    <aside className={cn('sh-panel sh-setup', panelOpen && 'is-open')} aria-label="Page setup">
      <div className="sh-panel-head">
        <h2>Page setup</h2>
        <button type="button" className="wb-icon sh-panel-close" aria-label="Close page setup" onClick={() => setPanelOpen(false)}><X size={16} /></button>
      </div>
      <Field label="Paper">
        <Segmented label="Paper" value={settings.paper} options={(Object.keys(papers) as PaperId[]).map((id) => ({ value: id, label: papers[id].label }))} onChange={(paper) => setSettings({ paper })} />
      </Field>
      <Field label="Orientation">
        <Segmented label="Orientation" value={settings.orientation} options={[{ value: 'portrait', label: 'Portrait' }, { value: 'landscape', label: 'Landscape' }]} onChange={setOrientation} />
      </Field>
      <Field label="Stickers per page" hint={items.length ? 'Picking one lays every sticker out again.' : undefined}>
        <div className="sh-presets" role="radiogroup" aria-label="Stickers per page">
          {gridPresets.map((entry) => {
            const grid = gridFor(entry.id, settings.orientation);
            return (
              <button key={entry.id} type="button" role="radio" aria-checked={preset === entry.id} className={cn('sh-preset', preset === entry.id && 'is-on')} onClick={() => applyPreset(entry.id)} aria-label={`${entry.count} per page`}>
                <span className="sh-preset-grid" style={{ gridTemplateColumns: `repeat(${grid.columns}, 1fr)`, gridTemplateRows: `repeat(${grid.rows}, 1fr)`, aspectRatio: settings.orientation === 'landscape' ? '1.414' : '0.707' }} aria-hidden>
                  {Array.from({ length: entry.count }, (_, index) => <i key={index} />)}
                </span>
                <b>{entry.count}</b>
              </button>
            );
          })}
        </div>
        <div className="sh-custom">
          <NumberField label="Columns" value={settings.columns} min={1} max={12} step={1} onCommit={(columns) => setSettings({ columns: Math.round(columns) })} />
          <span aria-hidden>×</span>
          <NumberField label="Rows" value={settings.rows} min={1} max={12} step={1} onCommit={(rows) => setSettings({ rows: Math.round(rows) })} />
          <button type="button" className="btn sh-wide" onClick={arrangeGrid} disabled={!items.length}><LayoutGrid size={14} /> Lay out {settings.columns * settings.rows} per page</button>
        </div>
      </Field>
      <Field label="Spacing">
        <div className="sh-pair">
          <NumberField label="Safe margin" suffix="mm" value={settings.margin} min={0} max={50} step={0.5} onCommit={(margin) => setSettings({ margin })} />
          <NumberField label="Between stickers" suffix="mm" value={settings.gap} min={0} max={50} step={0.5} onCommit={(gap) => setSettings({ gap })} />
        </div>
        <button type="button" className="btn sh-wide" onClick={tidyUp} disabled={!items.length}><Rows3 size={14} /> Tidy up, keeping sizes</button>
      </Field>
      <Field label="For the print shop">
        <Toggle label="Cut lines" hint="A thin magenta line around each sticker" checked={settings.cutLines} onChange={(cutLines) => setSettings({ cutLines })} />
        <Toggle label="Bleed" hint="Each picture reaches past its cut line" checked={settings.bleed > 0} onChange={(on) => setSettings({ bleed: on ? 2 : 0 })} />
        {settings.bleed > 0 ? <NumberField label="Bleed" suffix="mm" value={settings.bleed} min={0.5} max={10} step={0.5} onCommit={(bleed) => setSettings({ bleed })} /> : null}
      </Field>
      <Field label="Sizes in">
        <Segmented label="Sizes in" value={unit} options={[{ value: 'cm', label: 'cm' }, { value: 'mm', label: 'mm' }]} onChange={setUnit} />
      </Field>
    </aside>
  );

  const inspector = selectedItems.length ? (
    <aside className="sh-panel sh-inspector" aria-label={single ? 'Sticker' : `${selectedItems.length} stickers`}>
      <div className="sh-panel-head">
        <h2>{single ? 'Sticker' : `${selectedItems.length} stickers`}</h2>
        <button type="button" className="wb-icon" aria-label="Deselect" onClick={() => setSelected(new Set())}><X size={16} /></button>
      </div>
      {single ? (
        <div className="sh-inspect-art">
          <SafeImg src={single.image.thumbnailUrl || single.image.url} alt="" style={{ transform: single.rotation ? `rotate(${single.rotation}deg)` : undefined }} fallback={<span className="wb-image-gone" />} />
          <p title={single.image.name}>{single.image.name || 'Picture'}</p>
        </div>
      ) : null}
      <Field label={single ? 'Size' : 'Size of each'} hint={single ? `Shape kept · page ${single.page + 1}` : 'Longest side · shape kept'}>
        {single ? (
          <div className="sh-pair">
            <NumberField label="Width" suffix={unit} value={toUnit(single.w, unit)} min={unit === 'cm' ? 0.5 : 5} max={unit === 'cm' ? 42 : 420} step={unit === 'cm' ? 0.1 : 1} onCommit={(value) => sizeSelected(fromUnit(value, unit), 'w')} />
            <NumberField label="Height" suffix={unit} value={toUnit(single.h, unit)} min={unit === 'cm' ? 0.5 : 5} max={unit === 'cm' ? 42 : 420} step={unit === 'cm' ? 0.1 : 1} onCommit={(value) => sizeSelected(fromUnit(value, unit), 'h')} />
          </div>
        ) : (
          <NumberField label="Longest side" suffix={unit} value={toUnit(Math.max(...selectedItems.map(longest)), unit)} min={unit === 'cm' ? 0.5 : 5} max={unit === 'cm' ? 42 : 420} step={unit === 'cm' ? 0.1 : 1} onCommit={(value) => {
            const mm = fromUnit(value, unit);
            updateItems(selected, (item, current) => clampToPage(resizeTo(item, aspectOf(item.image, item.rotation) >= 1 ? mm : mm * aspectOf(item.image, item.rotation), current), current));
          }} />
        )}
        {single && items.length > 1 ? (
          <button type="button" className="btn sh-wide" onClick={() => sizeAll(longest(single))}>
            Make all {formatLength(longest(single), unit)} <span className="sh-muted">longest side</span>
          </button>
        ) : null}
      </Field>
      {single ? <Sharpness item={single} bleed={settings.bleed} unit={unit} inMargin={inMargin.has(single.id)} onSharpen={() => sharpen(single)} /> : soft.some((item) => selected.has(item.id)) ? (
        <p className="sh-note is-warn"><AlertTriangle size={14} /> {plural(soft.filter((item) => selected.has(item.id)).length, 'sticker')} will print under {minDpi} dpi.</p>
      ) : null}
      <div className="sh-actions">
        <button type="button" className="btn" onClick={rotateSelected}><RotateCw size={14} /> Turn 90° <kbd>R</kbd></button>
        <div className="sh-dup">
          <NumberField label="Copies" value={copies} min={1} max={200} step={1} onCommit={(value) => setCopies(Math.round(value))} compact />
          <button type="button" className="btn" onClick={() => duplicateSelected(copies)}><Copy size={14} /> Duplicate</button>
        </div>
        <button type="button" className="btn is-danger" onClick={removeSelected}><Trash2 size={14} /> Remove</button>
      </div>
    </aside>
  ) : null;

  return (
    <div className={cn('sh-layout', selectedItems.length > 0 && 'has-inspector')} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
      <header className="sh-top">
        <div className="wb-island">
          <Tip content="Back to the gallery (Esc)"><button ref={backRef} type="button" className="wb-icon" aria-label="Back to the gallery" onClick={() => void onClose()}><ArrowLeft size={17} /></button></Tip>
          <div className="wb-board-menu">
            <button type="button" className="wb-board-name" aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((value) => !value)}>
              <Sticker size={15} /><span>{doc.name}</span><ChevronDown size={14} />
            </button>
            {menuOpen ? (
              <>
                <button type="button" className="wb-menu-dismiss" aria-label="Close menu" tabIndex={-1} onClick={() => setMenuOpen(false)} />
                <div className="wb-menu" role="menu">
                  <div className="wb-menu-list">
                    {sheets.map((entry) => (
                      <button key={entry.id} type="button" role="menuitem" className={cn('wb-menu-item', entry.id === initial.id && 'is-current')} onClick={() => { setMenuOpen(false); onSwitch(entry.id); }}>
                        {entry.id === initial.id ? <Check size={14} /> : <Sticker size={14} />}<span>{entry.id === initial.id ? doc.name : entry.name}</span><em>{entry.id === initial.id ? items.length : entry.itemCount}</em>
                      </button>
                    ))}
                  </div>
                  <div className="wb-menu-sep" />
                  <button type="button" role="menuitem" className="wb-menu-item" onClick={() => { setMenuOpen(false); onCreate(); }}><Plus size={14} /><span>New sheet</span></button>
                  <button type="button" role="menuitem" className="wb-menu-item" onClick={() => void rename()}><Pencil size={14} /><span>Rename</span></button>
                  <button type="button" role="menuitem" className="wb-menu-item is-danger" onClick={() => { setMenuOpen(false); onDelete(); }}><Trash2 size={14} /><span>Delete sheet</span></button>
                </div>
              </>
            ) : null}
          </div>
          <span className={cn('wb-save', saveState === 'offline' && 'is-offline')} role="status" aria-live="polite">
            {saveState === 'saving' ? <><LoaderCircle className="wb-spin" size={12} /> Saving</> : saveState === 'offline' ? <><CloudOff size={12} /> Not saved yet</> : <><Check size={12} /> Saved</>}
          </span>
        </div>
        <div className="wb-island sh-history">
          <Tip content="Undo (⌘Z)"><button type="button" className="wb-icon" aria-label="Undo" disabled={!past.current.length} onClick={undo}><Undo2 size={16} /></button></Tip>
          <Tip content="Redo (⇧⌘Z)"><button type="button" className="wb-icon" aria-label="Redo" disabled={!future.current.length} onClick={redo}><Redo2 size={16} /></button></Tip>
          <Tip content="Page setup"><button type="button" className="wb-icon sh-setup-toggle" aria-label="Page setup" aria-expanded={panelOpen} onClick={() => setPanelOpen((value) => !value)}><Settings2 size={16} /></button></Tip>
        </div>
        <span className="sh-spacer" />
        <div className="wb-island sh-export-island">
          <span className="sh-summary">{summary}</span>
          <button type="button" className={cn('sh-export', exporting !== null && 'is-busy')} onClick={() => void exportPdf()} disabled={!items.length || exporting !== null} aria-busy={exporting !== null}>
            {exporting !== null ? <><LoaderCircle className="wb-spin" size={15} /> {exporting < 1 ? `Preparing ${Math.round(exporting * 100)}%` : 'Saving PDF'}</> : <><FileDown size={15} /> Export PDF</>}
          </button>
          {exporting !== null ? <Tip content="Stop"><button type="button" className="wb-icon" aria-label="Stop the export" onClick={() => exportAbort.current?.abort()}><X size={15} /></button></Tip> : null}
        </div>
      </header>

      {settingsPanel}
      {panelOpen ? <button type="button" className="sh-scrim" aria-label="Close page setup" tabIndex={-1} onClick={() => setPanelOpen(false)} /> : null}

      <nav className="sh-rail" aria-label="Pages">
        {pages.map((index) => (
          <button key={index} type="button" className={cn('sh-thumb', currentPage === index && 'is-on')} onClick={() => goToPage(index)} aria-label={`Page ${index + 1}`} aria-current={currentPage === index ? 'true' : undefined}>
            <span className="sh-thumb-paper" style={{ aspectRatio: `${size.w} / ${size.h}` }}>
              {items.filter((item) => item.page === index).map((item) => (
                <i key={item.id} style={{ left: `${(item.x / size.w) * 100}%`, top: `${(item.y / size.h) * 100}%`, width: `${(item.w / size.w) * 100}%`, height: `${(item.h / size.h) * 100}%` }} />
              ))}
            </span>
            <span className="sh-thumb-n">{index + 1}</span>
          </button>
        ))}
        <button type="button" className="sh-thumb sh-thumb-add" onClick={addPage} aria-label="Add a page"><Plus size={14} /></button>
      </nav>

      <div
        ref={scrollRef}
        className={cn('sh-stage', dropping && 'is-dropping')}
        onPointerDown={(event) => { if (event.target === event.currentTarget || (event.target as HTMLElement).closest('.sh-paper') && !(event.target as HTMLElement).closest('.sh-item')) setSelected(new Set()); }}
        onDragOver={onDragOver}
        onDragLeave={(event) => { if (event.currentTarget === event.target) setDropping(false); }}
        onDrop={onDrop}
      >
        <div className="sh-pages">
          {pages.map((index) => {
            const onPage = items.filter((item) => item.page === index);
            return (
              <section key={index} className="sh-page" aria-label={`Page ${index + 1} of ${pageCount}`}>
                <div className="sh-page-head">
                  <span>Page {index + 1}<em>{papers[settings.paper].label} {settings.orientation} · {plural(onPage.length, 'sticker')}</em></span>
                  {pageCount > 1 ? <Tip content="Remove this page"><button type="button" className="wb-icon sh-page-remove" aria-label={`Remove page ${index + 1}`} onClick={() => void deletePage(index)}><Trash2 size={14} /></button></Tip> : null}
                </div>
                <div
                  ref={(node) => { pageRefs.current[index] = node; }}
                  data-page={index}
                  className="sh-paper"
                  style={{ width: size.w * scale, height: size.h * scale }}
                >
                  <div className="sh-safe" style={{ left: area.x * scale, top: area.y * scale, width: area.w * scale, height: area.h * scale }} aria-hidden />
                  {guides && guides.page === index && guides.x !== null ? <div className="sh-guide is-v" style={{ left: guides.x * scale }} aria-hidden /> : null}
                  {guides && guides.page === index && guides.y !== null ? <div className="sh-guide is-h" style={{ top: guides.y * scale }} aria-hidden /> : null}
                  {onPage.map((item) => {
                    const dpi = printDpi(item, settings.bleed);
                    const isSoft = dpi > 0 && dpi < minDpi;
                    const on = selected.has(item.id);
                    const b = settings.bleed;
                    return (
                      <div
                        key={item.id}
                        className={cn('sh-item', on && 'is-on', isSoft && 'is-soft', inMargin.has(item.id) && 'is-margin', settings.cutLines && 'has-cut')}
                        style={{ left: item.x * scale, top: item.y * scale, width: item.w * scale, height: item.h * scale }}
                        role="button"
                        tabIndex={0}
                        aria-pressed={on}
                        aria-label={`${shortName(item.image.name)}, ${formatLength(item.w, unit)} by ${formatLength(item.h, unit)}${isSoft ? `, prints soft at ${dpi} dpi` : ''}`}
                        onPointerDown={(event) => onItemPointerDown(event, item)}
                        // Keyboard focus picks a sticker; a click already did in onPointerDown.
                        onFocus={(event) => { if (event.currentTarget.matches(':focus-visible') && !selected.has(item.id)) setSelected(new Set([item.id])); }}
                      >
                        <div className="sh-art" style={b ? { inset: -b * scale } : undefined}>
                          <SafeImg src={item.image.thumbnailUrl || item.image.url} alt="" draggable={false} decoding="async" style={artStyle(item, scale, b)} fallback={<span className="sh-gone"><AlertTriangle size={14} /> Picture missing</span>} />
                        </div>
                        {isSoft ? <span className={cn('sh-badge', item.w * scale < 90 && 'is-tight')} title={`Prints at ${dpi} dpi: under ${minDpi}, it may look blurry`}><AlertTriangle size={11} /> {dpi} dpi</span> : null}
                        {on && selected.size === 1 ? (
                          <>
                            <span className="sh-size" aria-hidden>{formatLength(item.w, unit)} × {formatLength(item.h, unit)}</span>
                            {['nw', 'ne', 'sw', 'se'].map((corner) => (
                              <span key={corner} className={cn('sh-handle', `is-${corner}`)} onPointerDown={(event) => onHandlePointerDown(event, item, corner)} aria-hidden />
                            ))}
                          </>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
          <button type="button" className="sh-add-page" onClick={addPage}><FilePlus2 size={15} /> Add a page</button>
        </div>
        {!items.length ? (
          <div className="sh-empty">
            <div className="wb-empty-card">
              <Sticker size={22} />
              <h2>Put your stickers on the sheet</h2>
              <p>They land four to a page. Drag to move, pull a corner to resize, or type an exact size. Then export a PDF for your print shop.</p>
              <div className="wb-empty-actions">
                <button type="button" className="btn is-primary" onClick={() => void addFavorites()}><Star size={14} /> Add all favorites</button>
                <button type="button" className="btn" onClick={() => setPickerOpen(true)}><ImagePlus size={14} /> Pick pictures</button>
                <button type="button" className="btn" onClick={() => fileRef.current?.click()}><Upload size={14} /> From your computer</button>
              </div>
            </div>
          </div>
        ) : null}
        {dropping ? <div className="sh-drop" aria-hidden><Upload size={20} /> Drop to add to the sheet</div> : null}
      </div>

      {inspector}

      <div className="wb-dock sh-dock">
        <div className="wb-island">
          <button type="button" className="wb-tool is-prompt" onClick={() => setPickerOpen(true)}><ImagePlus size={15} /> <span className="sh-tool-label">Add pictures</span></button>
          <Tip content="Every favorite not on the sheet yet"><button type="button" className="wb-tool" onClick={() => void addFavorites()}><Star size={15} /> <span className="sh-tool-label">Favorites</span></button></Tip>
          <Tip content="From your computer"><button type="button" className="wb-tool" onClick={() => fileRef.current?.click()} aria-label="Upload from your computer">{uploading ? <LoaderCircle className="wb-spin" size={15} /> : <Upload size={15} />}</button></Tip>
          <span className="wb-dock-sep" />
          <Tip content="Zoom out"><button type="button" className="wb-icon" aria-label="Zoom out" onClick={() => zoomBy(1 / 1.25)} disabled={scale <= minZoom}><Minus size={15} /></button></Tip>
          <Tip content="Fit a page"><button type="button" className="wb-zoom" aria-label="Fit a page" onClick={() => setScale(fitScale)}>{Math.round((scale / fitScale) * 100)}%</button></Tip>
          <Tip content="Zoom in"><button type="button" className="wb-icon" aria-label="Zoom in" onClick={() => zoomBy(1.25)} disabled={scale >= maxZoom}><Plus size={15} /></button></Tip>
          <Tip content="Fit a page"><button type="button" className="wb-icon sh-fit" aria-label="Fit a page" onClick={() => setScale(fitScale)}><Maximize size={15} /></button></Tip>
        </div>
      </div>

      <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" multiple hidden onChange={(event) => { const files = [...(event.target.files || [])]; event.target.value = ''; void uploadFiles(files); }} />
      <SheetPicker open={pickerOpen} onOpenChange={setPickerOpen} onAdd={(images) => addImages(images)} />
    </div>
  );
}

function Sharpness({ item, bleed, unit, inMargin, onSharpen }: { item: SheetItem; bleed: number; unit: LengthUnit; inMargin: boolean; onSharpen: () => void }) {
  const dpi = printDpi(item, bleed);
  const sharp = sharpWidth(item);
  return (
    <div className="sh-notes">
      {!dpi ? <p className="sh-note">Sharpness unknown: this picture didn’t say its size.</p>
        : dpi < minDpi ? (
          <div className="sh-note is-warn" role="status">
            <AlertTriangle size={14} />
            <span>Prints soft: {dpi} dpi, under {minDpi}. Up to {formatLength(Math.floor(sharp), unit)} wide stays sharp.</span>
            <button type="button" className="btn sh-small" onClick={onSharpen}>Shrink to sharp</button>
          </div>
        ) : <p className="sh-note is-ok"><Check size={14} /> Sharp: {dpi} dpi at this size</p>}
      {inMargin ? <p className="sh-note is-warn"><AlertTriangle size={14} /> Reaches into the safe margin: the print shop may trim it.</p> : null}
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="sh-field">
      <h3>{label}</h3>
      {children}
      {hint ? <p className="sh-hint">{hint}</p> : null}
    </section>
  );
}

function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (value: T) => void; label: string }) {
  return (
    <div className="sh-seg" role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <button key={option.value} type="button" role="radio" aria-checked={value === option.value} className={cn('sh-seg-item', value === option.value && 'is-on')} onClick={() => onChange(option.value)}>{option.label}</button>
      ))}
    </div>
  );
}

function Toggle({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="sh-toggle">
      <span><b>{label}</b><em>{hint}</em></span>
      <input type="checkbox" role="switch" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <i aria-hidden />
    </label>
  );
}

/**
 * A number typed freely and applied on Enter or leaving the field, so "5,5"
 * or a half-typed value never jumps a sticker around mid-keystroke.
 */
function NumberField({ label, value, min, max, step, suffix, compact = false, onCommit }: { label: string; value: number; min: number; max: number; step: number; suffix?: string; compact?: boolean; onCommit: (value: number) => void }) {
  const shown = String(Math.round(value * 100) / 100);
  const [draft, setDraft] = React.useState(shown);
  const [editing, setEditing] = React.useState(false);
  React.useEffect(() => { if (!editing) setDraft(shown); }, [shown, editing]);
  const commit = () => {
    setEditing(false);
    const parsed = Number(draft.replace(',', '.').replace(/[^\d.-]/g, ''));
    if (!draft.trim() || !Number.isFinite(parsed)) { setDraft(shown); return; }
    const clamped = Math.min(max, Math.max(min, parsed));
    setDraft(String(Math.round(clamped * 100) / 100));
    if (Math.abs(clamped - value) > 1e-9) onCommit(clamped);
  };
  const bump = (direction: number) => {
    const next = Math.min(max, Math.max(min, Math.round((value + direction * step) * 100) / 100));
    if (next !== value) onCommit(next);
  };
  const id = React.useId();
  return (
    <div className={cn('sh-number', compact && 'is-compact')}>
      <label htmlFor={id}>{label}</label>
      <div className="sh-number-box">
        <button type="button" tabIndex={-1} aria-label={`Less ${label.toLowerCase()}`} onClick={() => bump(-1)} disabled={value <= min}><Minus size={12} /></button>
        <input
          id={id}
          inputMode="decimal"
          value={draft}
          onFocus={(event) => { setEditing(true); event.currentTarget.select(); }}
          onChange={(event) => setDraft(event.target.value.slice(0, 8))}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === 'Enter') { event.preventDefault(); commit(); event.currentTarget.blur(); }
            if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setDraft(shown); setEditing(false); event.currentTarget.blur(); }
            if (event.key === 'ArrowUp' || event.key === 'ArrowDown') { event.preventDefault(); bump(event.key === 'ArrowUp' ? 1 : -1); }
          }}
        />
        {suffix ? <span className="sh-suffix">{suffix}</span> : null}
        <button type="button" tabIndex={-1} aria-label={`More ${label.toLowerCase()}`} onClick={() => bump(1)} disabled={value >= max}><Plus size={12} /></button>
      </div>
    </div>
  );
}
