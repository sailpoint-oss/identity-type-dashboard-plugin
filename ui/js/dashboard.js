/*
 * Identity Attribute Dashboard - main controller (dark mode, multi-chart, drill-down).
 *
 * Renders the dashboard into #idt-app and wires up all interactions.
 *
 * Public API:
 *   window.IdentityTypeDashboard.start()  -> bootstrap, called from page.xhtml
 */
(function (root) {
    'use strict';

    var api = root.IdentityTypeApi;
    var charts = root.IdentityTypeCharts;

    var THEME_KEY = 'idt-theme';
    var DIST_CHART_KEY = 'idt-dist-chart';
    var STATUS_CHART_KEY = 'idt-status-chart';

    /**
     * Define the display order for columns
     * Columns in this array will appear first in this order
     * Remaining columns will appear after in their original order
     */
    var COLUMN_ORDER = [
        'name',                    // Position 1
        'displayName',             // Position 2
        'firstName',               // Position 3
        'lastName',                // Position 4
        'email',                   // Position 5
        'status',                  // Position 6
        'department',              // Position 7
        'manager',                 // Position 8
        'identityType',            // Position 9
        'inactive',                // Position 10
        // Custom attributes will appear after these in their original order
    ];

    var state = {
        summary: null,
        distribution: null,
        selectedType: null,
        page: 1,
        pageSize: 50,
        drilldownPageSize: 20,
        statusFilter: null,
        distChartType: safeGetPref(DIST_CHART_KEY, 'doughnut'),
        statusChartType: safeGetPref(STATUS_CHART_KEY, 'bar'),
        attributeName: null,
        displayColumns: [],
        visibleColumns: [],
        availableAttributes: [],
        statsTableData: [],
        statsTablePage: 1,
        statsTablePageSize: 10,
        lastLoaded: null,
        drillIdentities: [],
        drillSearch: '',
        drillSort: { col: null, asc: true }
    };

    /**
     * Sort columns based on COLUMN_ORDER
     * Columns in COLUMN_ORDER appear first in that order
     * Remaining columns appear after in their original order
     */
    function sortColumnsByOrder(columns) {
        if (!columns || columns.length === 0) {
            return columns;
        }
        
        var sorted = [];
        var remaining = [];
        
        // First pass: add columns in COLUMN_ORDER
        for (var i = 0; i < COLUMN_ORDER.length; i++) {
            var colName = COLUMN_ORDER[i];
            if (columns.indexOf(colName) >= 0) {
                sorted.push(colName);
            }
        }
        
        // Second pass: add remaining columns not in COLUMN_ORDER
        for (var j = 0; j < columns.length; j++) {
            var col = columns[j];
            if (COLUMN_ORDER.indexOf(col) < 0) {
                remaining.push(col);
            }
        }
        
        // Combine: defined order + remaining columns
        return sorted.concat(remaining);
    }

    /* ---------------- preferences (localStorage with fallback) ---------------- */

    function safeGetPref(key, dflt) {
        try {
            var v = window.localStorage && window.localStorage.getItem(key);
            return v || dflt;
        } catch (e) { return dflt; }
    }

    function safeSetPref(key, val) {
        try {
            if (window.localStorage) window.localStorage.setItem(key, val);
        } catch (e) { /* ignore */ }
    }

    /* ---------------- theme ---------------- */

    function applyTheme(theme) {
        document.documentElement.setAttribute('data-theme', theme);
        safeSetPref(THEME_KEY, theme);
        var btn = document.getElementById('idt-theme-btn');
        if (btn) {
            btn.innerHTML = theme === 'dark' ? '<i class="fa fa-sun-o" aria-hidden="true"></i>' : '<i class="fa fa-moon-o" aria-hidden="true"></i>';
            btn.setAttribute('aria-label', theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
            btn.setAttribute('title', theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
        }
    }

    function toggleTheme() {
        var current = document.documentElement.getAttribute('data-theme') || 'light';
        var next = current === 'dark' ? 'light' : 'dark';
        applyTheme(next);
        // Re-render the type dots (the navy one is swapped for a lighter blue in dark mode) and the charts
        if (state.statsTableData && state.statsTableData.length) renderStatsTablePage();
        if (state.distribution) {
            charts.renderDistribution('idt-chart-dist', state.distribution, state.distChartType, onChartSelect);
            charts.renderStatus('idt-chart-status', state.distribution, state.statusChartType, onChartSelect);
        }
    }

    /* ---------------- bootstrap ---------------- */

    function start() {
        console.log('Dashboard start() called');
        // Apply saved theme before rendering
        applyTheme(safeGetPref(THEME_KEY, 'light'));

        var app = document.getElementById('idt-app');
        console.log('App element found:', app);
        if (!app) {
            console.error('ERROR: idt-app element not found!');
            return;
        }
        console.log('Calling renderShell...');
        renderShell(app);
        console.log('Calling loadAll...');
        loadAll();
    }

    function renderShell(app) {
        console.log('renderShell called, clearing app element');
        app.innerHTML = ''
            + '<div class="idt-header">'
            + '<div>'
            + '<h1 class="idt-title">Identity Attribute Dashboard</h1>'
            + '<p class="idt-subtitle" id="idt-attr-label">Loading configuration...</p>'
            + '</div>'
            + '<div class="idt-actions">'
            + '<button class="idt-icon-btn idt-theme-toggle" id="idt-theme-btn" title="Toggle theme" aria-label="Toggle theme"><i class="fa fa-moon-o" aria-hidden="true"></i></button>'
            + '<button class="idt-btn idt-btn-primary" id="idt-refresh"><i class="fa fa-refresh" aria-hidden="true"></i> Refresh</button>'
            + '</div>'
            + '</div>'
            + '<div class="idt-cards" id="idt-cards"></div>'
            + '<div class="idt-charts">'
            + '<div class="idt-chart-card">'
            + chartHead('idt-dist-header', 'Distribution by Attribute', 'idt-chart-dist', 'distribution')
            + '<div class="idt-canvas-wrap">'
            + '<div class="idt-chart-selector" id="idt-dist-selector">'
            + '<label><input type="radio" name="distChart" value="doughnut" /> Donut</label>'
            + '<label><input type="radio" name="distChart" value="pie" /> Pie</label>'
            + '<label><input type="radio" name="distChart" value="polarArea" /> Polar</label>'
            + '</div>'
            + '<canvas id="idt-chart-dist"></canvas>'
            + '</div>'
            + '</div>'
            + '<div class="idt-chart-card">'
            + chartHead('idt-status-header', 'Active vs inactive by Attribute', 'idt-chart-status', 'active-vs-inactive')
            + '<div class="idt-canvas-wrap">'
            + '<div class="idt-chart-selector" id="idt-status-selector">'
            + '<label><input type="radio" name="statusChart" value="bar" /> Column</label>'
            + '<label><input type="radio" name="statusChart" value="horizontalBar" /> Bar</label>'
            + '<label><input type="radio" name="statusChart" value="stackedBar" /> Stacked</label>'
            + '<label><input type="radio" name="statusChart" value="line" /> Line</label>'
            + '<label><input type="radio" name="statusChart" value="area" /> Area</label>'
            + '</div>'
            + '<canvas id="idt-chart-status"></canvas>'
            + '</div>'
            + '</div>'
            + '</div>'
            + '<div class="idt-card">'
            + '<div class="idt-card-header"><h3 id="idt-stats-header">Identity Attribute statistics</h3>'
            + '<span class="idt-hint">Click a row, chart slice or bar to drill down</span></div>'
            + '<div class="idt-table-wrapper"><table class="idt-table" id="idt-stats-table">'
            + '<thead><tr>'
            + '<th>Type</th><th class="idt-num">Total</th>'
            + '<th class="idt-stats-header">Active / Inactive</th>'
            + '<th></th>'
            + '</tr></thead>'
            + '<tbody><tr><td colspan="4" class="idt-empty">Loading...</td></tr></tbody>'
            + '</table></div>'
            + '<div class="idt-pagination" id="idt-stats-pagination"></div>'
            + '</div>'
            + '<div id="idt-drilldown"></div>';

        // Wire buttons
        document.getElementById('idt-refresh').addEventListener('click', function () {
            api.refresh().then(loadAll).catch(showError);
        });
        document.getElementById('idt-theme-btn').addEventListener('click', toggleTheme);
        var downloadBtns = document.querySelectorAll('.idt-chart-download');
        for (var d = 0; d < downloadBtns.length; d++) {
            downloadBtns[d].addEventListener('click', function (e) {
                var btn = e.currentTarget;
                charts.downloadPng(btn.getAttribute('data-canvas'),
                    'identity-' + (state.attributeName || 'type') + '-' + btn.getAttribute('data-name') + '.png');
            });
        }

        // Apply theme button icon now that DOM exists
        applyTheme(safeGetPref(THEME_KEY, 'light'));

        // Pre-check chart radio buttons based on saved prefs
        setRadioValue('distChart', state.distChartType);
        setRadioValue('statusChart', state.statusChartType);

        // Wire chart-type radio buttons
        var distRadios = document.querySelectorAll('input[name="distChart"]');
        for (var i = 0; i < distRadios.length; i++) {
            distRadios[i].addEventListener('change', function (e) {
                state.distChartType = e.target.value;
                safeSetPref(DIST_CHART_KEY, state.distChartType);
                if (state.distribution) {
                    charts.renderDistribution('idt-chart-dist', state.distribution, state.distChartType, onChartSelect);
                }
            });
        }
        var statusRadios = document.querySelectorAll('input[name="statusChart"]');
        for (var j = 0; j < statusRadios.length; j++) {
            statusRadios[j].addEventListener('change', function (e) {
                state.statusChartType = e.target.value;
                safeSetPref(STATUS_CHART_KEY, state.statusChartType);
                if (state.distribution) {
                    charts.renderStatus('idt-chart-status', state.distribution, state.statusChartType, onChartSelect);
                }
            });
        }
        console.log('renderShell complete - all event listeners attached');
    }

    function chartHead(headerId, title, canvasId, name) {
        return '<div class="idt-chart-head">'
            + '<h3 id="' + headerId + '">' + title + '</h3>'
            + '<button type="button" class="idt-icon-btn idt-chart-download" data-canvas="' + canvasId + '" data-name="' + name + '"'
            + ' title="Download as PNG" aria-label="Download chart as PNG"><i class="fa fa-download" aria-hidden="true"></i></button>'
            + '</div>';
    }

    // A click on a chart slice / bar opens the drill-down for that type (and status, for the Active / Inactive bars)
    function onChartSelect(type, status) {
        if (!type) return;
        state.selectedType = type;
        state.page = 1;
        state.statusFilter = status || null;
        loadDrilldown();
    }

    function setRadioValue(name, value) {
        var radios = document.querySelectorAll('input[name="' + name + '"]');
        for (var i = 0; i < radios.length; i++) {
            if (radios[i].value === value) {
                radios[i].checked = true;
                return;
            }
        }
        // Fallback to first if no match
        if (radios.length > 0) radios[0].checked = true;
    }

    /* ---------------- data loading ---------------- */

    function loadAll() {
        showLoadingCards();
        return Promise.all([api.getSummary(), api.getDistribution(), api.getConfig()])
            .then(function (results) {
                console.log('API responses loaded:', results);
                state.summary = results[0];
                state.distribution = results[1];
                var cfg = results[2];
                state.pageSize = cfg.pageSize || 50;
                state.attributeName = cfg.identityTypeAttribute || 'type';
                state.lastLoaded = new Date();
                state.displayColumns = cfg.displayColumns || [];
                state.availableAttributes = cfg.availableAttributes || [];

                console.log('State updated:', state);

                updateAttributeLabel(state.attributeName);
                updateChartHeaders(state.attributeName);
                renderCards(state.summary);
                renderStatsTable(state.distribution);

                try {
                    charts.renderDistribution('idt-chart-dist', state.distribution, state.distChartType, onChartSelect);
                } catch (e) {
                    console.error('Error rendering distribution chart:', e);
                }

                try {
                    charts.renderStatus('idt-chart-status', state.distribution, state.statusChartType, onChartSelect);
                } catch (e) {
                    console.error('Error rendering status chart:', e);
                }
            })
            .catch(function (err) {
                console.error('LoadAll error:', err);
                showError(err);
            });
    }

    /* ---------------- rendering ---------------- */

    function updateAttributeLabel(attr) {
        var el = document.getElementById('idt-attr-label');
        if (!el) return;
        var text = 'Categorising by identity attribute: ' + (attr || 'type');
        if (state.lastLoaded) {
            var d = state.lastLoaded;
            var hh = ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
            text += '  \u00b7  Updated ' + hh;
        }
        el.textContent = text;
        el.title = 'Data is cached on the server for a few minutes. Use Refresh to reload it.';
    }

    function updateChartHeaders(attr) {
        var upperAttr = (attr || 'type').toUpperCase();

        var distHeader = document.getElementById('idt-dist-header');
        if (distHeader) distHeader.textContent = 'Distribution by : ' + upperAttr;

        var statusHeader = document.getElementById('idt-status-header');
        if (statusHeader) statusHeader.textContent = 'Active vs Inactive by : ' + upperAttr;

        var statsHeader = document.getElementById('idt-stats-header');
        if (statsHeader) statsHeader.textContent = 'Identity Statistics by : ' + upperAttr;
    }

    function showLoadingCards() {
        var c = document.getElementById('idt-cards');
        if (c) c.innerHTML = '<div class="idt-card idt-card-stat"><span>Loading...</span></div>';
    }

    function renderCards(s) {
        var c = document.getElementById('idt-cards');
        if (!c) return;
        var total = s.totalIdentities || 0;
        function pct(n) {
            return total > 0 ? (n / total * 100).toFixed(1) + '% of all identities' : '';
        }
        var typeCount = (s.distributionByType || []).length;
        var classified = (s.distributionByType || []).reduce(function (sum, r) { return sum + (r.totalCount || 0); }, 0);
        var unclassified = Math.max(0, total - classified);
        c.innerHTML =
            card('Total identities', s.totalIdentities, 'idt-c-neutral', 'fa-users', 'All identities')
            + card('Active', s.activeIdentities, 'idt-c-green', 'fa-check-circle', pct(s.activeIdentities || 0))
            + card('Inactive', s.inactiveIdentities, 'idt-c-red', 'fa-ban', pct(s.inactiveIdentities || 0))
            + card('Identity types', typeCount, 'idt-c-purple', 'fa-tags', 'Grouped by ' + (state.attributeName || 'type'))
            + (unclassified > 0
                ? card('No ' + (state.attributeName || 'type') + ' value', unclassified, 'idt-c-muted', 'fa-question-circle',
                       'Not counted in the charts below (' + (total > 0 ? (unclassified / total * 100).toFixed(1) : 0) + '%)')
                : '');
    }

    function card(label, value, cls, icon, caption) {
        return ''
            + '<div class="idt-card idt-card-stat ' + cls + '">'
            + '<div class="idt-stat-label">' + esc(label) + '</div>'
            + '<div class="idt-stat-value">' + fmt(value) + '</div>'
            + (caption ? '<div class="idt-stat-caption">' + esc(caption) + '</div>' : '')
            + '<div class="idt-stat-icon" aria-hidden="true"><i class="fa ' + icon + '"></i></div>'
            + '</div>';
    }

    function renderStatsTable(rows) {
        var tbody = document.querySelector('#idt-stats-table tbody');
        if (!tbody) return;
        
        // Store all data for pagination
        state.statsTableData = rows || [];
        state.statsTablePage = 1;
        
        if (!rows || rows.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" class="idt-empty">No data. Check that the configured attribute is populated on identities.</td></tr>';
            return;
        }
        
        renderStatsTablePage();
    }

    function renderStatsTablePage() {
        var tbody = document.querySelector('#idt-stats-table tbody');
        if (!tbody || !state.statsTableData) return;
        
        var startIdx = (state.statsTablePage - 1) * state.statsTablePageSize;
        var endIdx = startIdx + state.statsTablePageSize;
        var pageData = state.statsTableData.slice(startIdx, endIdx);
        
        if (pageData.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" class="idt-empty">No data on this page.</td></tr>';
            return;
        }
        
        var html = '';
        pageData.forEach(function (r, i) {
            var activePercentage = r.activePercentage || 0;
            var inactivePercentage = 100 - activePercentage;
            var color = charts.color ? charts.color(startIdx + i) : '#172a45';

            // Slim stacked bar + readable label
            var barHtml = ''
                + '<div class="idt-bar-container" role="img" aria-label="' + activePercentage.toFixed(0) + '% active">'
                + '<div class="idt-bar-active" style="width: ' + activePercentage + '%;" '
                + 'title="' + fmt(r.activeCount) + ' Active (' + activePercentage.toFixed(1) + '%)"></div>'
                + '<div class="idt-bar-inactive" style="width: ' + inactivePercentage + '%;" '
                + 'title="' + fmt(r.inactiveCount) + ' Inactive (' + inactivePercentage.toFixed(1) + '%)"></div>'
                + '</div>'
                + '<span class="idt-bar-label"><b>' + activePercentage.toFixed(0) + '% active</b>'
                + '<span class="idt-bar-sep">|</span>' + fmt(r.activeCount) + ' active'
                + '<span class="idt-bar-sep">|</span>' + fmt(r.inactiveCount) + ' inactive</span>';

            html += ''
                + '<tr data-type="' + esc(r.identityType) + '" class="idt-row-click" tabindex="0">'
                + '<td><span class="idt-type-cell"><span class="idt-dot" style="background:' + color + '"></span>' + esc(r.identityType) + '</span></td>'
                + '<td class="idt-num">' + fmt(r.totalCount) + '</td>'
                + '<td class="idt-stats-bar">' + barHtml + '</td>'
                + '<td class="idt-num"><span class="idt-link">View <i class="fa fa-chevron-right" aria-hidden="true"></i></span></td>'
                + '</tr>';
        });
        tbody.innerHTML = html;

        tbody.querySelectorAll('.idt-row-click').forEach(function (tr) {
            tr.addEventListener('click', function () {
                var type = tr.getAttribute('data-type');
                selectType(type);
            });
            tr.addEventListener('keydown', function (e) {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    selectType(tr.getAttribute('data-type'));
                }
            });
        });
        
        // Render pagination controls
        renderStatsPagination();
    }

    function renderStatsPagination() {
        var totalPages = Math.ceil(state.statsTableData.length / state.statsTablePageSize);
        var paginationEl = document.getElementById('idt-stats-pagination');
        
        if (!paginationEl) {
            // Create pagination element if it doesn't exist
            var cardEl = document.querySelector('.idt-card:has(#idt-stats-table)');
            if (cardEl) {
                paginationEl = document.createElement('div');
                paginationEl.id = 'idt-stats-pagination';
                paginationEl.className = 'idt-pagination';
                cardEl.appendChild(paginationEl);
            } else {
                return;
            }
        }
        
        if (totalPages <= 1) {
            paginationEl.innerHTML = '';
            return;
        }
        
        var prev = state.statsTablePage > 1;
        var next = state.statsTablePage < totalPages;
        
        paginationEl.innerHTML = ''
            + '<button class="idt-btn idt-btn-small" id="idt-stats-prev"' + (prev ? '' : ' disabled') + '>&larr; Previous</button>'
            + '<span class="idt-page-info">Page ' + state.statsTablePage + ' of ' + totalPages + ' (' + state.statsTableData.length + ' total)</span>'
            + '<button class="idt-btn idt-btn-small" id="idt-stats-next"' + (next ? '' : ' disabled') + '>Next &rarr;</button>';
        
        if (prev) {
            document.getElementById('idt-stats-prev').addEventListener('click', function () {
                state.statsTablePage = Math.max(1, state.statsTablePage - 1);
                renderStatsTablePage();
            });
        }
        if (next) {
            document.getElementById('idt-stats-next').addEventListener('click', function () {
                state.statsTablePage = state.statsTablePage + 1;
                renderStatsTablePage();
            });
        }
    }

    /* ---------------- drill-down ---------------- */

    function selectType(type) {
        state.selectedType = type;
        state.page = 1;
        state.statusFilter = null;
        loadDrilldown();
    }

    function loadDrilldown() {
        var t = state.selectedType;
        if (!t) return;

        // Sort columns by defined order
        state.displayColumns = sortColumnsByOrder(state.displayColumns);
        
        // Initialize visible columns based on display columns
        state.visibleColumns = state.displayColumns.slice();

        var d = document.getElementById('idt-drilldown');

        // Build table header based on ALL display columns (hidden ones included)
        var headerHtml = buildDrillHeader();

        d.innerHTML =
            '<div class="idt-card idt-drill" id="idt-drill-card">'
            + '<div class="idt-card-header">'
            + '<h3>Drill-down: <span class="idt-c-blue-text">' + esc(t) + '</span></h3>'
            + '<div class="idt-drill-actions">'
            + '<input type="search" id="idt-drill-search" class="idt-search" placeholder="Search this page" aria-label="Search this page" />'
            + '<select id="idt-status-filter">'
            + '<option value="">All</option>'
            + '<option value="active">Active only</option>'
            + '<option value="inactive">Inactive only</option>'
            + '</select>'
            + '<select id="idt-pagesize-filter">'
            + '<option value="20">20 per page</option>'
            + '<option value="50">50 per page</option>'
            + '<option value="100">100 per page</option>'
            + '</select>'
            + '<button class="idt-btn idt-btn-small" id="idt-columns-btn" title="Select columns to display"><i class="fa fa-columns" aria-hidden="true"></i> Columns</button>'
            + '<a class="idt-btn idt-btn-small idt-btn-primary" id="idt-export" href="#"><i class="fa fa-download" aria-hidden="true"></i> Export CSV</a>'
            + '</div>'
            + '</div>'
            + '<div id="idt-columns-selector" class="idt-columns-selector" style="display:none;"></div>'
            + '<div id="idt-drill-summary" class="idt-drill-summary">Loading...</div>'
            + '<div class="idt-table-wrapper">'
            + '<table class="idt-table">'
            + '<thead>' + headerHtml + '</thead>'
            + '<tbody id="idt-drill-tbody"><tr><td colspan="' + state.displayColumns.length + '" class="idt-empty">Loading...</td></tr></tbody>'
            + '</table>'
            + '</div>'
            + '<div class="idt-pagination" id="idt-pagination"></div>'
            + '</div>';

        document.getElementById('idt-status-filter').addEventListener('change', function (e) {
            state.statusFilter = e.target.value || null;
            state.page = 1;
            fetchPage();
        });

        document.getElementById('idt-pagesize-filter').addEventListener('change', function (e) {
            state.drilldownPageSize = parseInt(e.target.value, 10);
            state.page = 1;
            fetchPage();
        });

        document.getElementById('idt-columns-btn').addEventListener('click', function () {
            toggleColumnSelector();
        });

        document.getElementById('idt-export').addEventListener('click', function (e) {
            e.preventDefault();
            // Pass the currently visible columns to export
            api.downloadCsv(t, state.statusFilter, state.visibleColumns).catch(showError);
        });

        // Set the dropdown to current drilldown page size
        document.getElementById('idt-pagesize-filter').value = state.drilldownPageSize;
        document.getElementById('idt-status-filter').value = state.statusFilter || '';

        // Search / sort work on the page that is currently loaded
        state.drillSearch = '';
        state.drillSort = { col: null, asc: true };
        document.getElementById('idt-drill-search').addEventListener('input', function (e) {
            state.drillSearch = e.target.value;
            renderDrillRows();
        });
        var drillHead = document.querySelector('#idt-drill-card thead');
        function sortDrill(th) {
            if (!th) return;
            var col = th.getAttribute('data-col');
            if (state.drillSort.col === col) {
                state.drillSort.asc = !state.drillSort.asc;
            } else {
                state.drillSort = { col: col, asc: true };
            }
            rebuildTableHeader();
            renderDrillRows();
        }
        drillHead.addEventListener('click', function (e) { sortDrill(e.target.closest('th[data-col]')); });
        drillHead.addEventListener('keydown', function (e) {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                sortDrill(e.target.closest('th[data-col]'));
            }
        });

        renderColumnSelector();
        fetchPage();
        d.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    function toggleColumnSelector() {
        var selector = document.getElementById('idt-columns-selector');
        if (selector.style.display === 'none') {
            selector.style.display = 'block';
        } else {
            selector.style.display = 'none';
        }
    }

    function renderColumnSelector() {
        var selector = document.getElementById('idt-columns-selector');
        if (!selector) return;

        var html = '<div class="idt-columns-list">';
        state.availableAttributes.forEach(function (attr) {
            var checked = state.displayColumns.indexOf(attr) >= 0 ? 'checked' : '';
            html += '<label class="idt-column-checkbox">'
                + '<input type="checkbox" value="' + esc(attr) + '" ' + checked + ' />'
                + ' ' + esc(formatColumnName(attr))
                + '</label>';
        });
        html += '</div>';

        selector.innerHTML = html;

        // Wire up checkboxes
        var checkboxes = selector.querySelectorAll('input[type="checkbox"]');
        checkboxes.forEach(function (cb) {
            cb.addEventListener('change', function () {
                updateDisplayColumns();
            });
        });
    }

    function updateDisplayColumns() {
        var selector = document.getElementById('idt-columns-selector');
        var checkboxes = selector.querySelectorAll('input[type="checkbox"]:checked');
        var newVisible = [];
        checkboxes.forEach(function (cb) {
            newVisible.push(cb.value);
        });

        console.log('Column update:', {
            displayColumns: state.displayColumns,
            newVisible: newVisible,
            allCheckboxes: selector.querySelectorAll('input[type="checkbox"]').length,
            checkedCheckboxes: checkboxes.length
        });

        if (newVisible.length === 0) {
            alert('Please select at least one column to display');
            return;
        }

        state.visibleColumns = newVisible;
        console.log('Updated state.visibleColumns to:', state.visibleColumns);

        // Update header visibility
        var headers = document.querySelectorAll('thead th[data-col-idx]');
        console.log('Found', headers.length, 'headers');
        headers.forEach(function (th) {
            var colIdx = parseInt(th.getAttribute('data-col-idx'), 10);
            var col = state.displayColumns[colIdx];
            console.log('Header col:', col, 'colIdx:', colIdx, 'visible?:', state.visibleColumns.indexOf(col) >= 0);
            if (state.visibleColumns.indexOf(col) >= 0) {
                th.style.display = '';
            } else {
                th.style.display = 'none';
            }
        });

        // Update body cell visibility
        var cells = document.querySelectorAll('tbody td[data-col-idx]');
        console.log('Found', cells.length, 'cells');
        cells.forEach(function (td) {
            var colIdx = parseInt(td.getAttribute('data-col-idx'), 10);
            var col = state.displayColumns[colIdx];
            if (state.visibleColumns.indexOf(col) >= 0) {
                td.style.display = '';
            } else {
                td.style.display = 'none';
            }
        });
        console.log('Column visibility update complete');
    }

    function fetchPage() {
        api.getIdentitiesByType(state.selectedType, state.page, state.drilldownPageSize, state.statusFilter)
            .then(renderDrilldownPage)
            .catch(showError);
    }

    function renderDrilldownPage(list) {
        var sum = document.getElementById('idt-drill-summary');
        if (sum) {
            sum.innerHTML = ''
                + '<span><b>' + fmt(list.totalCount) + '</b> total</span>'
                + '<span>Page <b>' + list.pageNumber + '</b> of <b>' + list.totalPages + '</b></span>'
                + '<span id="idt-drill-match" style="display:none"></span>';
        }

        // Update displayColumns from API response if provided
        if (list.displayColumns && list.displayColumns.length > 0) {
            // Sort columns by defined order
            state.displayColumns = sortColumnsByOrder(list.displayColumns);
            state.visibleColumns = state.displayColumns.slice();

            // Re-render the column selector with updated columns
            renderColumnSelector();

            // Rebuild table header with new columns
            rebuildTableHeader();
        }

        state.drillIdentities = list.identities || [];
        renderDrillRows();

        var pg = document.getElementById('idt-pagination');
        var prev = list.pageNumber > 1;
        var next = list.pageNumber < list.totalPages;
        pg.innerHTML = ''
            + '<button class="idt-btn idt-btn-small" id="idt-prev"' + (prev ? '' : ' disabled') + '>&larr; Previous</button>'
            + '<span class="idt-page-info">Page ' + list.pageNumber + ' of ' + list.totalPages + '</span>'
            + '<button class="idt-btn idt-btn-small" id="idt-next"' + (next ? '' : ' disabled') + '>Next &rarr;</button>';

        if (prev) {
            document.getElementById('idt-prev').addEventListener('click', function () {
                state.page = Math.max(1, state.page - 1);
                fetchPage();
            });
        }
        if (next) {
            document.getElementById('idt-next').addEventListener('click', function () {
                state.page = state.page + 1;
                fetchPage();
            });
        }
    }

    function buildDrillHeader() {
        var html = '<tr>';
        state.displayColumns.forEach(function (col, idx) {
            var hidden = state.visibleColumns.indexOf(col) < 0 ? ' style="display:none"' : '';
            var sorted = state.drillSort.col === col ? (state.drillSort.asc ? ' sorted-asc' : ' sorted-desc') : '';
            html += '<th data-col-idx="' + idx + '" data-col="' + esc(col) + '" class="idt-sortable' + sorted + '"' + hidden
                + ' tabindex="0" role="button" aria-label="' + esc(formatColumnName(col)) + ', click to sort">'
                + esc(formatColumnName(col)) + '<span class="idt-sort-icon" aria-hidden="true"></span></th>';
        });
        return html + '</tr>';
    }

    function contextPath() {
        if (window.SailPoint && window.SailPoint.CONTEXT_PATH) return window.SailPoint.CONTEXT_PATH;
        return '/' + window.location.pathname.split('/')[1];
    }

    function identityUrl(id) {
        return contextPath() + '/define/identity/identity.jsf?id=' + encodeURIComponent(id);
    }

    function drillCellText(identity, col) {
        var v = getIdentityFieldValue(identity, col);
        return v === null || v === undefined ? '' : String(v);
    }

    // Renders the loaded page of identities, applying the search box and the sort column
    function renderDrillRows() {
        var tbody = document.getElementById('idt-drill-tbody');
        if (!tbody) return;

        var all = state.drillIdentities || [];
        var rows = all.slice();
        var q = (state.drillSearch || '').trim().toLowerCase();
        if (q) {
            rows = rows.filter(function (identity) {
                return state.displayColumns.some(function (col) {
                    return drillCellText(identity, col).toLowerCase().indexOf(q) >= 0;
                });
            });
        }

        var sort = state.drillSort;
        if (sort.col) {
            var dir = sort.asc ? 1 : -1;
            rows.sort(function (a, b) {
                var x = drillCellText(a, sort.col).toLowerCase();
                var y = drillCellText(b, sort.col).toLowerCase();
                var nx = parseFloat(x), ny = parseFloat(y);
                if (!isNaN(nx) && !isNaN(ny) && String(nx) === x && String(ny) === y) return (nx - ny) * dir;
                return x < y ? -dir : (x > y ? dir : 0);
            });
        }

        var match = document.getElementById('idt-drill-match');
        if (match) {
            if (q) {
                match.style.display = '';
                match.innerHTML = '<b>' + rows.length + '</b> of <b>' + all.length + '</b> on this page match';
            } else {
                match.style.display = 'none';
            }
        }

        if (rows.length === 0) {
            tbody.innerHTML = '<tr><td colspan="' + state.displayColumns.length + '" class="idt-empty">'
                + (q ? 'No identities on this page match your search.' : 'No matching identities.') + '</td></tr>';
            return;
        }

        var html = '';
        rows.forEach(function (identity) {
            html += '<tr>';
            state.displayColumns.forEach(function (col, idx) {
                var value = getIdentityFieldValue(identity, col);
                var hidden = state.visibleColumns.indexOf(col) < 0 ? ' style="display:none"' : '';
                if (col === 'status') {
                    var statusCls = value === 'Active' ? 'idt-badge-green' : 'idt-badge-red';
                    html += '<td data-col-idx="' + idx + '"' + hidden + '><span class="idt-badge ' + statusCls + '">' + esc(value) + '</span></td>';
                } else if (col === 'name') {
                    var label = esc(value);
                    if (identity.id) {
                        label = '<a class="idt-link idt-id-link" href="' + esc(identityUrl(identity.id)) + '" target="_blank" rel="noopener noreferrer" title="Open this identity">' + label + '</a>';
                    }
                    html += '<td data-col-idx="' + idx + '" class="idt-mono"' + hidden + '>' + label + '</td>';
                } else {
                    html += '<td data-col-idx="' + idx + '"' + hidden + '>' + esc(value) + '</td>';
                }
            });
            html += '</tr>';
        });
        tbody.innerHTML = html;
    }

    function rebuildTableHeader() {
        var headerHtml = buildDrillHeader();

        // Only update the drilldown table header, not the stats table header
        var drillCard = document.getElementById('idt-drill-card');
        if (drillCard) {
            var thead = drillCard.querySelector('thead');
            if (thead) {
                thead.innerHTML = headerHtml;
            }
        }
    }

    /* ---------------- helpers ---------------- */

    function showError(err) {
        console.error('Identity Attribute Dashboard error:', err);
        var app = document.getElementById('idt-app');
        if (app) {
            var div = document.createElement('div');
            div.className = 'idt-error';
            div.textContent = 'Error: ' + (err && err.message ? err.message : err);
            app.insertBefore(div, app.firstChild);
            setTimeout(function () { div.remove(); }, 6000);
        }
    }

    function getIdentityFieldValue(id, fieldName) {
        if (fieldName === 'status') {
            return id.status || (id.inactive ? 'Inactive' : 'Active');
        }
        if (id.hasOwnProperty(fieldName)) {
            var value = id[fieldName];
            // Handle boolean values properly (false should show as "false", not empty)
            if (value === null || value === undefined) {
                return '';
            }
            // Convert boolean to string
            if (typeof value === 'boolean') {
                return value ? 'true' : 'false';
            }
            return value;
        }
        if (id.attributes && id.attributes.hasOwnProperty(fieldName)) {
            var attrValue = id.attributes[fieldName];
            // Handle boolean values properly
            if (attrValue === null || attrValue === undefined) {
                return '';
            }
            // Convert boolean to string
            if (typeof attrValue === 'boolean') {
                return attrValue ? 'true' : 'false';
            }
            return attrValue;
        }
        return '';
    }

    function formatColumnName(colName) {
        // Convert camelCase or snake_case to Title Case
        if (colName === 'status') return 'Status';
        if (colName === 'name') return 'Name';
        if (colName === 'displayName') return 'Display Name';
        if (colName === 'firstName') return 'First Name';
        if (colName === 'lastName') return 'Last Name';
        if (colName === 'email') return 'Email';
        if (colName === 'department') return 'Department';
        if (colName === 'manager') return 'Manager';
        if (colName === 'identityType') return 'Identity Type';
        if (colName === 'sAMAccountName') return 'SAMAccount Name';
        if (colName === 'empID') return 'Employee ID';        
        // Generic formatting for other attributes
        return colName.replace(/([A-Z])/g, ' $1').replace(/^./, function (str) {
            return str.toUpperCase();
        }).trim();
    }

    function fmt(n) {
        if (n == null) return '-';
        return Number(n).toLocaleString();
    }

    function esc(s) {
        if (s == null) return '';
        return String(s)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    root.IdentityTypeDashboard = { start: start };
}(typeof window !== 'undefined' ? window : this));
