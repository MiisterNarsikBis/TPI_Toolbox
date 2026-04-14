import { BaseModule } from '../../core/abstract/BaseModule';
import { IModuleConfigSchema } from '../../core/interfaces/IModuleConfig';
import { createElement } from '../../utils/DomUtils';
import { CatalogueParser } from './CatalogueParser';
import { OwnedParser } from './OwnedParser';
import { ROIModal } from './ROIModal';
import { calculateROI } from './ROICalculator';
import {
    CONFIG_DEFAULTS,
    CONFIG_KEYS,
    ROI_PAGE_MATCH,
    ROI_SELECTORS,
    ROI_STRINGS,
} from './constants';
import { AttractionEntry, ROIResult } from './interfaces';
import './styles.scss';

/**
 * Module: Calculateur de ROI des attractions.
 *
 * Activates on the owned-attractions page and adds a "ROI" button.
 * When clicked, it fetches the buy catalogue, merges it with the owned list,
 * computes an efficiency score for each attraction, and displays a ranked modal.
 *
 * Configuration (v2.1.0 system):
 *   - Prix terrain €/m²   (number)
 *   - Remise négociation % (number)
 *   - Afficher onglet "Améliorer" (boolean)
 *   - Nombre max de résultats (number)
 */
export class RideROIModule extends BaseModule {
    private _btn: HTMLButtonElement | null = null;
    private _modal: ROIModal | null = null;
    private _catalogueParser = new CatalogueParser();
    private _ownedParser = new OwnedParser();
    private _isLoading = false;

    // -------------------------------------------------------------------------
    // BaseModule identity
    // -------------------------------------------------------------------------

    public get id(): string {
        return 'ride_roi';
    }

    public get name(): string {
        return 'Calculateur de ROI';
    }

    public get description(): string {
        return "Calcule et classe le retour sur investissement de chaque attraction selon son impact sur la note globale du parc (moyenne Top-42).";
    }

    // -------------------------------------------------------------------------
    // Configuration schema (v2.1.0)
    // -------------------------------------------------------------------------

    public override getConfigSchema(): IModuleConfigSchema {
        return {
            options: [
                {
                    key: CONFIG_KEYS.PRIX_M2,
                    label: 'Prix du terrain (€/m²)',
                    description:
                        "Coût d'achat du terrain par mètre carré, inclus dans le coût de construction.",
                    type: 'number',
                    defaultValue: CONFIG_DEFAULTS.PRIX_M2,
                    min: 100,
                    max: 50_000,
                    step: 100,
                },
                {
                    key: CONFIG_KEYS.NEGO_PCT,
                    label: 'Remise négociation (%)',
                    description:
                        'Réduction sur le prix catalogue et les coûts de thématisation grâce aux compétences de négociation.',
                    type: 'number',
                    defaultValue: CONFIG_DEFAULTS.NEGO_PCT,
                    min: 0,
                    max: 100,
                    step: 1,
                },
                {
                    key: CONFIG_KEYS.SHOW_OWNED_TAB,
                    label: 'Afficher l\'onglet "Améliorer"',
                    description:
                        'Affiche un second onglet listant vos attractions possédées et le gain potentiel d\'une thématisation supplémentaire.',
                    type: 'boolean',
                    defaultValue: CONFIG_DEFAULTS.SHOW_OWNED_TAB,
                },
                {
                    key: CONFIG_KEYS.MAX_RESULTS,
                    label: 'Nombre maximum de résultats',
                    description: 'Limite le nombre de lignes affichées dans chaque onglet.',
                    type: 'number',
                    defaultValue: CONFIG_DEFAULTS.MAX_RESULTS,
                    min: 5,
                    max: 200,
                    step: 5,
                },
            ],
        };
    }

    // -------------------------------------------------------------------------
    // Lifecycle
    // -------------------------------------------------------------------------

    protected onEnable(): void {
        if (!this._isTargetPage()) return;
        this._modal = new ROIModal();
        this._injectButton();
    }

    protected onDisable(): void {
        this._btn?.remove();
        this._btn = null;
        this._modal?.close();
        this._modal = null;
    }

    // -------------------------------------------------------------------------
    // Private helpers
    // -------------------------------------------------------------------------

    private _isTargetPage(): boolean {
        return document.location.href.includes(ROI_PAGE_MATCH);
    }

    /**
     * Injects the ROI trigger button into the filter bar.
     * Falls back to the filter grid if the parent container is not found.
     */
    private _injectButton(): void {
        const container =
            document.querySelector(ROI_SELECTORS.BUTTON_CONTAINER) ??
            document.querySelector('.park-attractions-filters__grid');

        if (!container) {
            this._logger.warn('Attractions filter container not found – ROI button not injected.');
            return;
        }

        this._btn = createElement(
            'button',
            {
                id: ROI_SELECTORS.BUTTON_ID,
                type: 'button',
                title: ROI_STRINGS.BTN_TITLE,
            },
            [ROI_STRINGS.BTN_LABEL],
        ) as HTMLButtonElement;

        this._btn.addEventListener('click', () => void this._openModal());
        container.appendChild(this._btn);
    }

    /** Fetches data, computes ROI for all attractions, and opens the modal. */
    private async _openModal(): Promise<void> {
        if (this._isLoading || !this._modal) return;

        this._isLoading = true;
        this._setButtonLoading(true);

        try {
            const prixM2 = this.getConfigValue<number>(CONFIG_KEYS.PRIX_M2, CONFIG_DEFAULTS.PRIX_M2);
            const negoPct = this.getConfigValue<number>(CONFIG_KEYS.NEGO_PCT, CONFIG_DEFAULTS.NEGO_PCT);
            const showOwnedTab = this.getConfigValue<boolean>(
                CONFIG_KEYS.SHOW_OWNED_TAB,
                CONFIG_DEFAULTS.SHOW_OWNED_TAB,
            );
            const maxResults = this.getConfigValue<number>(
                CONFIG_KEYS.MAX_RESULTS,
                CONFIG_DEFAULTS.MAX_RESULTS,
            );

            // 1. Fetch catalogue (attractions available to buy)
            const catalogue = await this._catalogueParser.fetch();
            this._logger.info(`Catalogue fetched: ${catalogue.length} attraction(s).`);

            // 2. Parse owned attractions from current page
            const ownedRaw = this._ownedParser.parse();
            this._logger.info(`Owned attractions found: ${ownedRaw.length}.`);

            // 3. Enrich owned with catalogue data (price, surface, type, hypeBase)
            const catalogueById = new Map(catalogue.map((a) => [a.id, a]));
            const ownedAttractions: AttractionEntry[] = ownedRaw.map((owned) => {
                const cat = catalogueById.get(owned.id);
                if (!cat) return owned;
                return {
                    ...owned,
                    price: cat.price,
                    surface: cat.surface,
                    type: cat.type,
                    constructor: cat.constructor,
                    hypeBase: cat.hypeBase > 0 ? cat.hypeBase : owned.hypeBase,
                };
            });

            // 4. Compute current park top-42 average
            const parkAvg = this._computeParkAvg(ownedAttractions);

            // 5. Calculate ROI: buy tab — exclude attractions already owned by the player
            const buyResults: ROIResult[] = catalogue
                .filter((attr) => !attr.owned)
                .map((attr) => calculateROI(attr, ownedAttractions, prixM2, negoPct))
                .filter((r): r is ROIResult => r !== null)
                .sort((a, b) => b.efficacite - a.efficacite)
                .slice(0, maxResults);

            // 6. Calculate ROI: upgrade tab (owned with enough data)
            const upgradeResults: ROIResult[] = ownedAttractions
                .filter((a) => a.price > 0)
                .map((attr) => calculateROI(attr, ownedAttractions, prixM2, negoPct))
                .filter((r): r is ROIResult => r !== null && r.upgradeCost > 0)
                .sort((a, b) => b.efficacite - a.efficacite)
                .slice(0, maxResults);

            this._modal.open(buyResults, upgradeResults, parkAvg, prixM2, negoPct);
        } catch (error) {
            this._logger.error(`ROI calculation failed: ${(error as Error).message}`);
        } finally {
            this._isLoading = false;
            this._setButtonLoading(false);
        }
    }

    /**
     * Computes the current top-42 average hype score from the owned attractions list.
     */
    private _computeParkAvg(ownedAttractions: AttractionEntry[]): number {
        if (ownedAttractions.length === 0) return 0;

        const themaBonus = (pts: number): number => {
            if (pts < 61) return 0;
            if (pts < 151) return 1;
            if (pts < 226) return 2;
            if (pts < 300) return 3;
            return 4;
        };

        const scores = ownedAttractions.map(
            (a) => a.hypeBase + themaBonus(a.themaFile + a.themaStation + a.themaGeneral),
        );

        const top42 = scores.sort((a, b) => b - a).slice(0, 42);
        return top42.reduce((s, v) => s + v, 0) / top42.length;
    }

    private _setButtonLoading(loading: boolean): void {
        if (!this._btn) return;
        this._btn.textContent = loading ? ROI_STRINGS.LOADING : ROI_STRINGS.BTN_LABEL;
        this._btn.disabled = loading;
    }
}
