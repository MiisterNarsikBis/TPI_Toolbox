import { AttractionEntry, ROIResult } from './interfaces';

/**
 * Returns the hype bonus granted by the current thematisation total points.
 * Breakpoints: 0 pts → +0, 61 → +1, 151 → +2, 226 → +3, 300 → +4.
 */
export function calcThemaBonus(points: number): number {
    if (points < 61) return 0;
    if (points < 151) return 1;
    if (points < 226) return 2;
    if (points < 300) return 3;
    return 4;
}

/**
 * Returns the number of thematisation points needed to reach the next bonus tier.
 * Returns 0 when already at maximum (300+ pts).
 */
function calcNextLevelPoints(points: number): number {
    if (points < 61) return 61 - points;
    if (points < 151) return 151 - points;
    if (points < 226) return 226 - points;
    if (points < 300) return 300 - points;
    return 0;
}

/**
 * Returns the current thematisation tier (0–4).
 */
function calcThemaTier(points: number): number {
    return calcThemaBonus(points);
}

/**
 * Unit costs for thematisation per point (T = cheapest, U = V = 2×T).
 * Coasters: price / 25. Flatrides: price / 100.
 */
function calcUnitCosts(type: string, price: number): { T: number; U: number; V: number } {
    const T = type === 'c' ? price / 25 : price / 100;
    return { T, U: T * 2, V: T * 2 };
}

/**
 * Estimates the cheapest cost to reach the next thematisation bonus tier.
 * Uses the cheapest unit cost (T).
 */
function calcUpgradeCost(
    type: string,
    price: number,
    nextPoints: number,
    negoPct: number,
): number {
    if (nextPoints <= 0 || price <= 0) return 0;
    const { T } = calcUnitCosts(type, price);
    return Math.round(nextPoints * T * (1 - negoPct / 100));
}

/**
 * Computes the top-42 average hype score for a list of attractions.
 * The park rating is driven by the average of the 42 highest-hype attractions.
 */
function computeTop42Avg(scores: number[]): number {
    if (scores.length === 0) return 0;
    const top42 = [...scores].sort((a, b) => b - a).slice(0, 42);
    return top42.reduce((s, v) => s + v, 0) / top42.length;
}

/**
 * Calculates the ROI result for a single attraction.
 *
 * @param attraction  - The attraction to evaluate (owned or catalogue).
 * @param ownedList   - All currently owned attractions (used for top-42 simulation).
 * @param prixM2      - Land cost per m² in €.
 * @param negoPct     - Negotiation skill discount percentage (0–100).
 * @returns ROIResult or null if essential data is missing.
 */
export function calculateROI(
    attraction: AttractionEntry,
    ownedList: AttractionEntry[],
    prixM2: number,
    negoPct: number,
): ROIResult | null {
    const E = attraction.hypeBase;
    const F = attraction.price;
    const H = attraction.surface;

    if (E <= 0) return null;
    if (!attraction.owned && F <= 0) return null;

    const P = attraction.themaFile;
    const Q = attraction.themaStation;
    const R = attraction.themaGeneral;
    const W = P + Q + R;

    const S = calcThemaBonus(W);
    const X = calcNextLevelPoints(W);
    const themaLevel = calcThemaTier(W);

    const negoMult = 1 - negoPct / 100;

    // Full construction cost: land + discounted catalogue price
    const Z = Math.round(H * prixM2 + F * negoMult);

    // Cost to reach next thematisation tier
    const Y = calcUpgradeCost(attraction.type, F, X, negoPct);

    // Long-term cost to reach max hype (base + 4) including all thema upgrades
    const { T, U, V } = calcUnitCosts(attraction.type, F);
    const AI = E + 4; // max hype case
    const AH = Math.round(Z + T * 150 + U * 100 + V * 175); // total max cost
    const AJ = AI > 0 ? Math.ceil(AH / AI) : 0; // cost per max-hype unit

    // Long-term index (AK): logarithmic convergence metric toward note 10
    const GLOBAL_TARGET = 10;
    let AK = 0;
    if (AI > 0 && AI !== GLOBAL_TARGET) {
        const ratio = (GLOBAL_TARGET - 0.1) / AI;
        if (ratio > 0 && Number.isFinite(ratio)) {
            const denom = Math.floor((AJ / 1000) * Math.log(ratio));
            if (denom !== 0 && Number.isFinite(denom)) {
                AK = Math.ceil(-1 * (10000 / denom));
            }
        }
    }

    const isOwned = attraction.owned;
    const costPerHype = isOwned ? Y : Math.round(Z / Math.max(E, 1));
    const costForDisplay = isOwned ? Y : Z;

    // --- Top-42 simulation ---
    const ownedScores = ownedList.map((a) => {
        const w = a.themaFile + a.themaStation + a.themaGeneral;
        return a.hypeBase + calcThemaBonus(w);
    });

    const currentAvg = computeTop42Avg(ownedScores);
    let newAvg: number;

    if (ownedList.length === 0) {
        newAvg = E + S;
    } else if (isOwned) {
        const upgraded = [...ownedScores];
        const myIdx = ownedList.findIndex((a) => a.id === attraction.id);
        if (myIdx >= 0) upgraded[myIdx] = E + S + 1;
        newAvg = computeTop42Avg(upgraded);
    } else {
        newAvg = computeTop42Avg([...ownedScores, E + S]);
    }

    const evolutionGlobal = Math.round((newAvg - currentAvg) * 1000) / 1000;
    const globalCurrent = Math.round(currentAvg * 100) / 100;
    const globalExpected = Math.round(newAvg * 100) / 100;

    let efficacite = 0;
    if (costPerHype > 0 && evolutionGlobal > 0) {
        efficacite = Math.round((evolutionGlobal / costPerHype) * 1e9 * 100) / 100;
    } else if (costPerHype > 0 && evolutionGlobal !== 0) {
        efficacite = Math.round((costPerHype / 1000) * evolutionGlobal * 100) / 100;
    }

    return {
        id: attraction.id,
        name: attraction.name,
        type: attraction.type,
        constructor: attraction.constructor,
        owned: isOwned,
        price: F,
        surface: H,
        hypeBase: E,
        hypeThema: S,
        hypeTotal: E + S,
        hypeMax: E + 4,
        themaPoints: W,
        themaLevel,
        themaNextPoints: X,
        constructCost: Z,
        upgradeCost: Y,
        costPerHype,
        costPerHypeMax: AJ,
        longTermIndex: AK,
        evolutionGlobal,
        globalCurrent,
        globalExpected,
        efficacite,
        costForDisplay,
    };
}
