/**
 * An attraction entry, from the catalogue or owned list.
 */
export interface AttractionEntry {
    id: string;
    name: string;
    /** 'c' = coaster, 'f' = flatride, 'unknown' = not identified */
    type: 'c' | 'f' | 'unknown';
    /** Manufacturer / constructor name */
    constructor: string;
    /** Base hype rating (1–10) from the catalogue */
    hypeBase: number;
    /** Catalogue price in € */
    price: number;
    /** Footprint area in m² */
    surface: number;
    owned: boolean;
    themaFile: number;
    themaStation: number;
    themaGeneral: number;
}

/**
 * The computed ROI result for a single attraction.
 */
export interface ROIResult {
    id: string;
    name: string;
    type: 'c' | 'f' | 'unknown';
    constructor: string;
    owned: boolean;
    /** Catalogue price in € (for detail panel) */
    price: number;
    /** Footprint in m² (for detail panel) */
    surface: number;
    /** Base hype (from catalogue) */
    hypeBase: number;
    /** Hype bonus from thematisation (0–4) */
    hypeThema: number;
    /** Current total hype (base + thema) */
    hypeTotal: number;
    /** Maximum achievable hype (base + 4) */
    hypeMax: number;
    /** Total thematisation points invested */
    themaPoints: number;
    /** Current thematisation bonus tier (0–4) */
    themaLevel: number;
    /** Points needed to reach the next thematisation tier (0 = maxed) */
    themaNextPoints: number;
    /** Full construction cost: land + catalogue price with negotiation */
    constructCost: number;
    /** Cost to reach the next thematisation bonus tier */
    upgradeCost: number;
    /** Cost reference used for efficiency ratio (construction÷hype or upgrade cost) */
    costPerHype: number;
    /** Long-term cost to reach maximum hype (all thematisation tiers) */
    costPerHypeMax: number;
    /** Long-term investment index (AK from the model) */
    longTermIndex: number;
    /** Δ in park top-42 average if this attraction is built / upgraded */
    evolutionGlobal: number;
    /** Park top-42 average before action */
    globalCurrent: number;
    /** Park top-42 average after action */
    globalExpected: number;
    /**
     * Efficiency score: higher is better.
     * (evolutionGlobal / costPerHype) × 1e9
     */
    efficacite: number;
    /** Cost to display in the UI (constructCost for new, upgradeCost for owned) */
    costForDisplay: number;
}
