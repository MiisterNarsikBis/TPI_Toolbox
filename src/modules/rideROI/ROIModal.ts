import { ROI_SELECTORS, ROI_STRINGS } from './constants';
import { ROIResult } from './interfaces';

type FilterMode = 'all' | 'buy' | 'owned';

/**
 * Builds and manages the ROI calculator modal.
 * Single unified table with filter, expandable detail rows, and visual hype bars.
 */
export class ROIModal {
    private _overlay: HTMLElement | null = null;
    private _allResults: ROIResult[] = [];
    private _activeFilter: FilterMode = 'all';
    private _expandedIds: Set<string> = new Set();
    private _parkAvg = 0;
    private _prixM2 = 0;
    private _negoPct = 0;

    private _handleEscape = (e: KeyboardEvent) => {
        if (e.key === 'Escape') this.close();
    };

    /**
     * Opens the modal.
     * @param buyResults     - Unowned attractions sorted by efficiency.
     * @param upgradeResults - Owned attractions sorted by efficiency.
     * @param parkAvg        - Current park top-42 average hype.
     * @param prixM2         - Land price used for this calculation.
     * @param negoPct        - Negotiation discount used for this calculation.
     */
    open(
        buyResults: ROIResult[],
        upgradeResults: ROIResult[],
        parkAvg: number,
        prixM2: number,
        negoPct: number,
    ): void {
        if (this._overlay) return;

        // Merge into a single list: best efficiency first across both groups
        this._allResults = [...buyResults, ...upgradeResults].sort(
            (a, b) => b.efficacite - a.efficacite,
        );
        this._parkAvg = parkAvg;
        this._prixM2 = prixM2;
        this._negoPct = negoPct;
        this._activeFilter = 'all';
        this._expandedIds.clear();

        this._overlay = this._build();
        document.body.appendChild(this._overlay);
        document.body.style.overflow = 'hidden';
        document.addEventListener('keydown', this._handleEscape);
    }

    close(): void {
        if (!this._overlay) return;
        this._overlay.remove();
        this._overlay = null;
        document.body.style.overflow = '';
        document.removeEventListener('keydown', this._handleEscape);
    }

    // -------------------------------------------------------------------------

    private _build(): HTMLElement {
        const overlay = document.createElement('div');
        overlay.id = ROI_SELECTORS.MODAL_ID;
        overlay.className = 'tpi-roi-overlay';
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) this.close();
        });

        const modal = document.createElement('div');
        modal.className = 'tpi-roi-modal';

        modal.appendChild(this._buildHeader());
        modal.appendChild(this._buildFilterBar());

        const tableWrap = document.createElement('div');
        tableWrap.className = 'tpi-roi-table-wrap';
        tableWrap.appendChild(this._buildTable());
        modal.appendChild(tableWrap);

        overlay.appendChild(modal);
        return overlay;
    }

    private _buildHeader(): HTMLElement {
        const owned = this._allResults.filter((r) => r.owned).length;
        const toBuy = this._allResults.filter((r) => !r.owned).length;

        const h = document.createElement('div');
        h.className = 'tpi-roi-header';
        h.innerHTML = `
            <div class="tpi-roi-header__left">
                <span class="tpi-roi-title">${ROI_STRINGS.MODAL_TITLE}</span>
                <span class="tpi-roi-stat">
                    <strong>${owned}</strong> possédée(s) ·
                    <strong>${toBuy}</strong> à construire ·
                    Note top‑42 : <strong>${this._parkAvg.toFixed(2)}/10</strong>
                </span>
            </div>
            <div class="tpi-roi-header__params">
                <span class="tpi-roi-param">Terrain : <strong>${this._prixM2.toLocaleString('fr-FR')} €/m²</strong></span>
                <span class="tpi-roi-param">Négo : <strong>${this._negoPct} %</strong></span>
            </div>
            <button class="tpi-roi-close" title="Fermer (Échap)">✕</button>
        `;
        h.querySelector('.tpi-roi-close')!.addEventListener('click', () => this.close());
        return h;
    }

    private _buildFilterBar(): HTMLElement {
        const bar = document.createElement('div');
        bar.className = 'tpi-roi-filterbar';

        bar.innerHTML = `
            <span class="tpi-roi-filterbar__label">
                Efficacité = Δnote (top‑42) / coût × 10⁹ · cliquer une ligne pour le détail
            </span>
            <label class="tpi-roi-filterbar__select-wrap">
                Afficher
                <select class="tpi-roi-filter-select">
                    <option value="all">Toutes</option>
                    <option value="buy">À acheter</option>
                    <option value="owned">Possédées</option>
                </select>
            </label>
        `;

        bar.querySelector('select')!.addEventListener('change', (e) => {
            this._activeFilter = (e.target as HTMLSelectElement).value as FilterMode;
            this._refreshTable();
        });

        return bar;
    }

    private _buildTable(): HTMLElement {
        const table = document.createElement('table');
        table.className = 'tpi-roi-table';
        table.innerHTML = `
            <thead>
                <tr>
                    <th class="tpi-roi-th tpi-roi-th--rank">#</th>
                    <th class="tpi-roi-th">Attraction</th>
                    <th class="tpi-roi-th tpi-roi-th--center">Hype</th>
                    <th class="tpi-roi-th tpi-roi-th--center">Max</th>
                    <th class="tpi-roi-th tpi-roi-th--center">Théma</th>
                    <th class="tpi-roi-th tpi-roi-th--right">Coût</th>
                    <th class="tpi-roi-th tpi-roi-th--right">Coût/Hype</th>
                    <th class="tpi-roi-th tpi-roi-th--center">Evol. Note</th>
                    <th class="tpi-roi-th tpi-roi-th--right">Indice LT</th>
                    <th class="tpi-roi-th tpi-roi-th--right">Efficacité ↑</th>
                    <th class="tpi-roi-th tpi-roi-th--center">Statut</th>
                </tr>
            </thead>
        `;

        const tbody = document.createElement('tbody');
        tbody.className = 'tpi-roi-tbody';
        table.appendChild(tbody);

        this._fillTbody(tbody);
        return table;
    }

    private _fillTbody(tbody: HTMLElement): void {
        tbody.innerHTML = '';
        const visible = this._getVisible();

        if (visible.length === 0) {
            const tr = document.createElement('tr');
            tr.innerHTML = `<td colspan="11" class="tpi-roi-empty">${ROI_STRINGS.EMPTY}</td>`;
            tbody.appendChild(tr);
            return;
        }

        visible.forEach((r, i) => {
            tbody.appendChild(this._buildMainRow(r, i + 1));
            if (this._expandedIds.has(r.id)) {
                tbody.appendChild(this._buildDetailRow(r));
            }
        });
    }

    private _refreshTable(): void {
        const tbody = this._overlay?.querySelector('.tpi-roi-tbody') as HTMLElement | null;
        if (tbody) this._fillTbody(tbody);
    }

    private _getVisible(): ROIResult[] {
        switch (this._activeFilter) {
            case 'buy':   return this._allResults.filter((r) => !r.owned);
            case 'owned': return this._allResults.filter((r) => r.owned);
            default:      return this._allResults;
        }
    }

    // -------------------------------------------------------------------------
    // Row builders
    // -------------------------------------------------------------------------

    private _buildMainRow(r: ROIResult, rank: number): HTMLElement {
        const tr = document.createElement('tr');
        tr.className = 'tpi-roi-row';
        if (this._expandedIds.has(r.id)) tr.classList.add('tpi-roi-row--expanded');

        const typeLabel = r.type === 'c' ? 'Coaster' : r.type === 'f' ? 'Flatride' : '?';
        const typeClass = r.type === 'c' ? 'tpi-roi-badge--coaster' : 'tpi-roi-badge--flatride';

        const impactColor =
            r.evolutionGlobal > 0.01 ? '#4ade80'
            : r.evolutionGlobal > 0   ? '#86efac'
            : r.evolutionGlobal < 0   ? '#f87171'
            : '#6b7280';

        const effColor =
            r.efficacite > 10 ? '#4ade80'
            : r.efficacite > 2  ? '#86efac'
            : r.efficacite > 0  ? '#facc15'
            : '#6b7280';

        const statusBadge = r.owned
            ? `<span class="tpi-roi-status tpi-roi-status--owned">Possédée</span>`
            : `<span class="tpi-roi-status tpi-roi-status--buy">À acheter</span>`;

        const themaText = r.themaNextPoints > 0
            ? `T${r.themaLevel}→T${r.themaLevel + 1}: ${r.themaNextPoints} pts`
            : `<span style="color:#4ade80">MAX</span>`;

        const cost = r.owned ? r.upgradeCost : r.constructCost;

        tr.innerHTML = `
            <td class="tpi-roi-td tpi-roi-td--rank">${rank}</td>
            <td class="tpi-roi-td tpi-roi-td--name">
                <span class="tpi-roi-badge ${typeClass}">${typeLabel}</span>
                ${r.constructor ? `<span class="tpi-roi-constructor">${r.constructor}</span>` : ''}
                <span class="tpi-roi-name">${r.name}</span>
            </td>
            <td class="tpi-roi-td tpi-roi-td--center">
                ${this._buildHypeBar(r.hypeTotal, r.hypeMax)}
            </td>
            <td class="tpi-roi-td tpi-roi-td--center tpi-roi-muted">${r.hypeMax}</td>
            <td class="tpi-roi-td tpi-roi-td--center tpi-roi-small">${themaText}</td>
            <td class="tpi-roi-td tpi-roi-td--right">${cost > 0 ? this._fmtCost(cost) : '—'}</td>
            <td class="tpi-roi-td tpi-roi-td--right tpi-roi-muted">${r.costPerHype > 0 ? this._fmtCost(r.costPerHype) : '—'}</td>
            <td class="tpi-roi-td tpi-roi-td--center" style="color:${impactColor};font-weight:600">
                ${r.evolutionGlobal !== 0 ? (r.evolutionGlobal > 0 ? '+' : '') + r.evolutionGlobal.toFixed(3) : '<span style="color:#6b7280">aucun</span>'}
            </td>
            <td class="tpi-roi-td tpi-roi-td--right tpi-roi-muted">${r.longTermIndex || '—'}</td>
            <td class="tpi-roi-td tpi-roi-td--right" style="color:${effColor};font-weight:700">
                ${r.efficacite > 0 ? r.efficacite.toLocaleString('fr-FR', { maximumFractionDigits: 2 }) : '—'}
            </td>
            <td class="tpi-roi-td tpi-roi-td--center">${statusBadge}</td>
        `;

        tr.addEventListener('click', () => this._toggleDetail(r.id));
        return tr;
    }

    private _buildDetailRow(r: ROIResult): HTMLElement {
        const tr = document.createElement('tr');
        tr.className = 'tpi-roi-detail-row';

        const fields = [
            ['ID Attraction', r.id],
            ['Type', r.type === 'c' ? 'Coaster' : r.type === 'f' ? 'Flatride' : '?'],
            ['Constructeur', r.constructor || '—'],
            ['Prix catalogue', r.price > 0 ? this._fmtCost(r.price) : '—'],
            ['Surface', r.surface > 0 ? `${r.surface.toLocaleString('fr-FR')} m²` : '—'],
            ['Hype base / max', `${r.hypeBase} / ${r.hypeMax}`],
            ['Bonus thémato actuel', `+${r.hypeThema} (${r.themaPoints} pts, Tier ${r.themaLevel})`],
            ['Hype totale', `${r.hypeTotal} / ${r.hypeMax}`],
            ['Points → prochain palier', r.themaNextPoints > 0 ? `${r.themaNextPoints} pts` : 'Maxé'],
            ['Coût upgrade thémato', r.upgradeCost > 0 ? this._fmtCost(r.upgradeCost) : '—'],
            ['Coût construction total', r.constructCost > 0 ? this._fmtCost(r.constructCost) : '—'],
            ['Coût / hype (référence)', r.costPerHype > 0 ? this._fmtCost(r.costPerHype) : '—'],
            ['Coût / hype max', r.costPerHypeMax > 0 ? this._fmtCost(r.costPerHypeMax) : '—'],
            ['Indice long terme', r.longTermIndex || '—'],
            ['Note globale actuelle', r.globalCurrent.toFixed(2)],
            ['Note globale attendue', r.globalExpected.toFixed(2)],
            ['Δ note (impact parc)', r.evolutionGlobal !== 0 ? (r.evolutionGlobal > 0 ? '+' : '') + r.evolutionGlobal.toFixed(4) : 'aucun'],
            ['Efficacité', r.efficacite > 0 ? r.efficacite.toLocaleString('fr-FR', { maximumFractionDigits: 2 }) : '—'],
        ];

        const cells = fields
            .map(([label, val]) => `<div class="tpi-roi-detail-field"><span class="tpi-roi-detail-label">${label}</span><span class="tpi-roi-detail-val">${val}</span></div>`)
            .join('');

        tr.innerHTML = `<td colspan="11"><div class="tpi-roi-detail-panel">${cells}</div></td>`;
        return tr;
    }

    private _toggleDetail(id: string): void {
        if (this._expandedIds.has(id)) {
            this._expandedIds.delete(id);
        } else {
            this._expandedIds.add(id);
        }
        this._refreshTable();
    }

    // -------------------------------------------------------------------------
    // Helpers
    // -------------------------------------------------------------------------

    private _buildHypeBar(current: number, max: number): string {
        const pct = max > 0 ? Math.round((current / max) * 100) : 0;
        const color =
            pct >= 90 ? '#4ade80'
            : pct >= 70 ? '#86efac'
            : pct >= 50 ? '#facc15'
            : '#f87171';
        return `
            <div class="tpi-roi-hype-wrap">
                <span class="tpi-roi-hype-num" style="color:${color}">${current}</span>
                <div class="tpi-roi-hype-bar">
                    <div class="tpi-roi-hype-fill" style="width:${pct}%;background:${color}"></div>
                </div>
            </div>
        `;
    }

    private _fmtCost(value: number): string {
        if (!value) return '—';
        if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(2)} Md€`;
        if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(2)} M€`;
        if (value >= 1_000) return `${Math.round(value / 1000)} k€`;
        return `${value.toLocaleString('fr-FR')} €`;
    }
}
