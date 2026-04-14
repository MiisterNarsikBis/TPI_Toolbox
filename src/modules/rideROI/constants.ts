/** Page URL fragment that triggers the module */
export const ROI_PAGE_MATCH = 'attractions.php';

/** DOM selectors used by the module */
export const ROI_SELECTORS = {
    /** Container in which the ROI button is injected (same filter bar as zone filter) */
    BUTTON_CONTAINER: '.park-attractions-filters',
    BUTTON_ID: 'tpi-roi-calc-btn',
    MODAL_ID: 'tpi-roi-modal-overlay',
    /** Buttons carrying the attraction JSON payload on the owned-attractions page */
    OWNED_CARD: 'button[data-attraction]',
    /** Cards on the buy catalogue page */
    CATALOGUE_CARD: 'article.js-buy-new-card',
} as const;

/** User-facing strings */
export const ROI_STRINGS = {
    BTN_LABEL: '📊 ROI',
    BTN_TITLE: 'Calculateur de retour sur investissement',
    MODAL_TITLE: 'Calculateur de ROI',
    LOADING: 'Chargement...',
    TAB_BUY: 'À acheter',
    TAB_UPGRADE: 'Améliorer (possédées)',
    EMPTY: 'Aucune donnée disponible.',
} as const;

/** Configuration option keys */
export const CONFIG_KEYS = {
    PRIX_M2: 'prixM2',
    NEGO_PCT: 'negoPct',
    SHOW_OWNED_TAB: 'showOwnedTab',
    MAX_RESULTS: 'maxResults',
} as const;

/** Default values for configuration options */
export const CONFIG_DEFAULTS = {
    PRIX_M2: 4000,
    NEGO_PCT: 0,
    SHOW_OWNED_TAB: true,
    MAX_RESULTS: 50,
} as const;
