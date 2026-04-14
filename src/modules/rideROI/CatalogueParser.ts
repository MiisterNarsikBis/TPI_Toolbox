import { AttractionEntry } from './interfaces';
import { ROI_SELECTORS } from './constants';

/**
 * Fetches and parses the attraction buy catalogue from the game server.
 * Source page: /dashboard/park/attractions_buy_new.php
 */
export class CatalogueParser {
    /**
     * Fetches the buy catalogue page and returns a list of attraction entries.
     * Uses same-origin credentials (the user must be logged in).
     */
    async fetch(): Promise<AttractionEntry[]> {
        const response = await window.fetch('/dashboard/park/attractions_buy_new.php', {
            credentials: 'same-origin',
        });

        if (!response.ok) {
            throw new Error(`Failed to fetch catalogue: HTTP ${response.status}`);
        }

        const html = await response.text();
        const doc = new DOMParser().parseFromString(html, 'text/html');
        return this.parse(doc);
    }

    /**
     * Parses attraction cards from an already-loaded document.
     * @param doc - The parsed HTML document of the buy catalogue page.
     */
    parse(doc: Document): AttractionEntry[] {
        const cards = doc.querySelectorAll<HTMLElement>(ROI_SELECTORS.CATALOGUE_CARD);
        const entries: AttractionEntry[] = [];

        cards.forEach((card) => {
            const id = card.getAttribute('data-attraction-id') || '';
            if (!id) return;

            const type = this._normalizeType(card.getAttribute('data-type') || '');
            const hypeBase = parseInt(card.getAttribute('data-hype') || '0', 10);

            // data-price = catalogue price only (before land cost)
            // data-bundle-price = catalogue price + land at the server-side default rate
            const price = parseInt(
                (card.getAttribute('data-price') || '0').replace(/\s/g, ''),
                10,
            );
            const bundlePrice = parseInt(
                (card.getAttribute('data-bundle-price') || '0').replace(/\s/g, ''),
                10,
            );

            // Derive footprint: the server bundles land at ~4000 €/m²
            // surface ≈ (bundle - price) / DEFAULT_LAND_PRICE
            const surface = this._deriveSurface(price, bundlePrice, card);
            const name = this._parseName(card);

            // data-owned="1" means the player already owns this attraction
            const isOwned = card.getAttribute('data-owned') === '1';
            const constructor = (card.getAttribute('data-constructor') || '').replace(/&amp;/g, '&');

            if (hypeBase <= 0) return;

            entries.push({
                id,
                name,
                type,
                constructor,
                hypeBase,
                price,
                surface,
                owned: isOwned,
                themaFile: 0,
                themaStation: 0,
                themaGeneral: 0,
            });
        });

        return entries;
    }

    private _normalizeType(raw: string): 'c' | 'f' | 'unknown' {
        const lower = raw.toLowerCase();
        if (lower === 'c' || lower.includes('coaster') || lower.includes('montagnes')) return 'c';
        if (lower === 'f' || lower.includes('flatride') || lower.includes('flat')) return 'f';
        return 'unknown';
    }

    private _parseName(card: HTMLElement): string {
        // The game renders the attraction name in the first <h2> of the card
        const h2 = card.querySelector('h2');
        const h2Text = h2?.firstChild?.textContent?.trim() || h2?.textContent?.trim();
        if (h2Text) return h2Text;

        // Fallbacks
        const candidates = ['h3', 'h4', '[class*="name"]', '[class*="title"]', 'strong'];
        for (const sel of candidates) {
            const el = card.querySelector(sel);
            const text = el?.textContent?.trim();
            if (text) return text;
        }
        return `Attraction #${card.getAttribute('data-attraction-id')}`;
    }

    /**
     * Derives the footprint in m² from the price differential.
     * The server bundles land at a fixed default rate (~4000 €/m²).
     * Falls back to DOM text scanning if derivation fails.
     */
    private _deriveSurface(price: number, bundlePrice: number, card: HTMLElement): number {
        const DEFAULT_LAND_RATE = 4000;
        if (price > 0 && bundlePrice > price) {
            return Math.round((bundlePrice - price) / DEFAULT_LAND_RATE);
        }

        // Prefer explicit data attribute
        const dataSurface = card.getAttribute('data-surface') || card.getAttribute('data-area');
        if (dataSurface) return parseInt(dataSurface.replace(/\s/g, ''), 10);

        // Last resort: text scan for "NNN m²"
        const match = (card.textContent || '').match(/(\d[\d\s]*)\s*m²/);
        if (match) return parseInt(match[1].replace(/\s/g, ''), 10);

        return 0;
    }
}
