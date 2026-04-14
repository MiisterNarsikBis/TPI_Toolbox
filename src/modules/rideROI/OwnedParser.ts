import { AttractionEntry } from './interfaces';
import { ROI_SELECTORS } from './constants';

/** Shape of the JSON payload stored in `data-attraction` attributes */
interface RawAttractionData {
    id_attraction?: string | number;
    nom_officiel?: string;
    hype?: string | number;
    /** Game-provided type string: "coaster" | "flatride" | … */
    type?: string;
    thematisation?: {
        thematisation_file?: string | number;
        thematisation_gare?: string | number;
        thematisation_generale?: string | number;
    };
}

/**
 * Parses the list of owned attractions directly from the current page DOM.
 * Reads the JSON payload stored in the `data-attraction` attribute on each card.
 */
export class OwnedParser {
    /**
     * Parses owned attractions from a document (defaults to the current page).
     * @param doc - The document to parse. Defaults to `document`.
     */
    parse(doc: Document = document): AttractionEntry[] {
        const cards = doc.querySelectorAll<HTMLElement>(ROI_SELECTORS.OWNED_CARD);
        const entries: AttractionEntry[] = [];

        cards.forEach((card) => {
            const raw = card.getAttribute('data-attraction');
            if (!raw) return;

            let data: RawAttractionData;
            try {
                // The attribute value is HTML-encoded in some game builds
                const decoded = raw
                    .replace(/&quot;/g, '"')
                    .replace(/&amp;/g, '&')
                    .replace(/&#039;/g, "'");
                data = JSON.parse(decoded);
            } catch {
                return; // Skip malformed entries
            }

            const id = String(data.id_attraction ?? '').trim();
            if (!id) return;

            const thema = data.thematisation ?? {};
            const themaFile = Number(thema.thematisation_file) || 0;
            const themaStation = Number(thema.thematisation_gare) || 0;
            const themaGeneral = Number(thema.thematisation_generale) || 0;

            entries.push({
                id,
                name: data.nom_officiel?.trim() || `Attraction #${id}`,
                // type enriched from JSON; price/surface/constructor enriched later from catalogue
                type: this._normalizeType(data.type || ''),
                constructor: '',
                hypeBase: Number(data.hype) || 0,
                price: 0,
                surface: 0,
                owned: true,
                themaFile,
                themaStation,
                themaGeneral,
            });
        });

        return entries;
    }

    private _normalizeType(raw: string): 'c' | 'f' | 'unknown' {
        const lower = raw.toLowerCase();
        if (lower === 'c' || lower.includes('coaster')) return 'c';
        if (lower === 'f' || lower.includes('flatride') || lower.includes('flat')) return 'f';
        return 'unknown';
    }
}
