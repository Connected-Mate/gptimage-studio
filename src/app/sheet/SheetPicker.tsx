import React from 'react';
import { Check, LoaderCircle, Sticker } from 'lucide-react';
import { listReferenceAssets } from '../api';
import { Modal } from '../Modal';
import { SafeImg } from '../SafeImg';
import { cn } from '../format';
import { galleryImages, imageFromAsset } from './store';
import type { SheetImage } from './layout';

type Source = 'favorites' | 'gallery' | 'upload';
type Page = { items: SheetImage[]; cursor: string; hasMore: boolean; loaded: boolean; loading: boolean; error: string };
const emptyPage = (): Page => ({ items: [], cursor: '', hasMore: false, loaded: false, loading: false, error: '' });
const sources: { id: Source; label: string }[] = [
  { id: 'favorites', label: 'Favorites' },
  { id: 'gallery', label: 'All pictures' },
  { id: 'upload', label: 'Uploads' }
];

async function fetchPage(source: Source, cursor: string) {
  if (source === 'upload') {
    const page = await listReferenceAssets('upload', cursor, 60);
    return { items: page.items.map(imageFromAsset).filter((item): item is SheetImage => Boolean(item)), nextCursor: page.nextCursor || '', hasMore: Boolean(page.hasMore) };
  }
  return galleryImages({ favorites: source === 'favorites', cursor });
}

/**
 * Pictures for the sticker sheet, several at a time: favourites first (what
 * people star is usually what they print), the whole gallery, or uploads.
 * Hidden stays out: a sheet is kept in the open data folder.
 */
export function SheetPicker({ open, onOpenChange, onAdd }: { open: boolean; onOpenChange: (open: boolean) => void; onAdd: (images: SheetImage[]) => void }) {
  const [source, setSource] = React.useState<Source>('favorites');
  const [pages, setPages] = React.useState<Record<Source, Page>>({ favorites: emptyPage(), gallery: emptyPage(), upload: emptyPage() });
  const [chosen, setChosen] = React.useState<Map<string, SheetImage>>(new Map());

  const load = React.useCallback(async (which: Source, more = false) => {
    let cursor = '';
    setPages((current) => {
      cursor = more ? current[which].cursor : '';
      return { ...current, [which]: { ...current[which], loading: true, error: '' } };
    });
    try {
      const page = await fetchPage(which, cursor);
      setPages((current) => ({ ...current, [which]: { items: more ? [...current[which].items, ...page.items] : page.items, cursor: page.nextCursor, hasMore: page.hasMore, loaded: true, loading: false, error: '' } }));
    } catch (error) {
      setPages((current) => ({ ...current, [which]: { ...current[which], loading: false, error: error instanceof Error ? error.message : 'Couldn’t load the pictures' } }));
    }
  }, []);

  React.useEffect(() => {
    if (!open) return;
    setChosen(new Map());
    setPages({ favorites: emptyPage(), gallery: emptyPage(), upload: emptyPage() });
  }, [open]);
  React.useEffect(() => {
    if (open && !pages[source].loaded && !pages[source].loading && !pages[source].error) void load(source);
  }, [open, source, pages, load]);

  const page = pages[source];
  const toggle = (image: SheetImage) => setChosen((current) => {
    const next = new Map(current);
    if (next.has(image.url)) next.delete(image.url); else next.set(image.url, image);
    return next;
  });
  const allShownChosen = page.items.length > 0 && page.items.every((image) => chosen.has(image.url));
  const toggleAll = () => setChosen((current) => {
    const next = new Map(current);
    for (const image of page.items) {
      if (allShownChosen) next.delete(image.url); else next.set(image.url, image);
    }
    return next;
  });
  const add = () => {
    if (!chosen.size) return;
    onAdd([...chosen.values()]);
    onOpenChange(false);
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      size="wide"
      icon={<Sticker size={17} />}
      title="Add pictures to the sheet"
      description="Pick as many as you like. Each one lands in a free spot; resize them after."
      className="wb-picker"
      footer={
        <>
          {page.items.length ? <button type="button" className="btn sh-picker-all" onClick={toggleAll}>{allShownChosen ? 'Clear' : `Select all ${page.items.length}`}</button> : null}
          <button type="button" className="btn" onClick={() => onOpenChange(false)}>Cancel</button>
          <button type="button" className="btn is-primary" disabled={!chosen.size} onClick={add}>{chosen.size ? `Add ${chosen.size}` : 'Add'}</button>
        </>
      }
    >
      <div className="wb-picker-body">
        <div className="wb-picker-tabs" role="tablist" aria-label="Where from">
          {sources.map((which) => (
            <button key={which.id} type="button" role="tab" aria-selected={source === which.id} className={cn('wb-picker-tab', source === which.id && 'is-on')} onClick={() => setSource(which.id)}>
              {which.label}
            </button>
          ))}
        </div>
        <div className="wb-picker-grid sh-picker-grid" role="listbox" aria-multiselectable="true" aria-label={sources.find((which) => which.id === source)?.label}>
          {page.items.map((image) => {
            const on = chosen.has(image.url);
            return (
              <button key={image.url} type="button" role="option" aria-selected={on} className={cn('wb-picker-item', on && 'is-on')} onClick={() => toggle(image)} title={image.name}>
                <SafeImg src={image.thumbnailUrl || image.url} alt={image.name || 'Picture'} loading="lazy" decoding="async" fallback={<span className="wb-image-gone" aria-label="Image not found" />} />
                {on ? <i aria-hidden><Check size={12} /></i> : null}
              </button>
            );
          })}
        </div>
        {page.loading ? <p className="wb-picker-note"><LoaderCircle className="wb-spin" size={14} /> Loading…</p> : null}
        {page.error ? <p className="wb-picker-note is-error" role="alert">{page.error} <button type="button" className="btn" onClick={() => void load(source)}>Try again</button></p> : null}
        {page.loaded && !page.items.length ? (
          <p className="wb-picker-note">{source === 'favorites' ? 'No favorites yet. Star pictures in the gallery and they show up here.' : source === 'gallery' ? 'Nothing generated yet.' : 'No uploads yet. Drop images on the sheet to add some.'}</p>
        ) : null}
        {page.hasMore && !page.loading ? <button type="button" className="btn wb-picker-more" onClick={() => void load(source, true)}>Load more</button> : null}
      </div>
    </Modal>
  );
}
