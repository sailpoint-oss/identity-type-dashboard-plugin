/*
 * Identity Type Dashboard - main controller (WITH DARK MODE + MULTI-CHART).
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
        statsTablePageSize: 10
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
            btn.innerHTML = theme === 'dark' ? '☀️' : '🌙';
            btn.setAttribute('title', theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
        }
    }

    function toggleTheme() {
        var current = document.documentElement.getAttribute('data-theme') || 'light';
        var next = current === 'dark' ? 'light' : 'dark';
        applyTheme(next);
        // Re-render charts so they pick up new theme colors
        if (state.distribution) {
            charts.renderDistribution('idt-chart-dist', state.distribution, state.distChartType);
            charts.renderStatus('idt-chart-status', state.distribution, state.statusChartType);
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
            + '<button class="idt-theme-toggle" id="idt-theme-btn" title="Toggle theme">🌙</button>'
            + '<button class="idt-btn" id="idt-refresh">Refresh</button>'
            + '</div>'
            + '</div>'
            + '<div class="idt-cards" id="idt-cards"></div>'
            + '<div class="idt-charts">'
            + '<div class="idt-chart-card">'
            + '<h3 id="idt-dist-header">Distribution by Attribute</h3>'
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
            + '<h3 id="idt-status-header">Active vs inactive by Attribute</h3>'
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
            + '<span class="idt-hint">Click a row to drill down</span></div>'
            + '<table class="idt-table" id="idt-stats-table">'
            + '<thead><tr>'
            + '<th>Type</th><th class="idt-num">Total</th>'
            + '<th class="idt-stats-header">Active / Inactive</th>'
            + '<th></th>'
            + '</tr></thead>'
            + '<tbody><tr><td colspan="4" class="idt-empty">Loading...</td></tr></tbody>'
            + '</table>'
            + '<div class="idt-pagination" id="idt-stats-pagination"></div>'
            + '</div>'
            + '<div id="idt-drilldown"></div>';

        // Wire buttons
        document.getElementById('idt-refresh').addEventListener('click', function () {
            api.refresh().then(loadAll).catch(showError);
        });
        document.getElementById('idt-theme-btn').addEventListener('click', toggleTheme);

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
                    charts.renderDistribution('idt-chart-dist', state.distribution, state.distChartType);
                }
            });
        }
        var statusRadios = document.querySelectorAll('input[name="statusChart"]');
        for (var j = 0; j < statusRadios.length; j++) {
            statusRadios[j].addEventListener('change', function (e) {
                state.statusChartType = e.target.value;
                safeSetPref(STATUS_CHART_KEY, state.statusChartType);
                if (state.distribution) {
                    charts.renderStatus('idt-chart-status', state.distribution, state.statusChartType);
                }
            });
        }
        console.log('renderShell complete - all event listeners attached');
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
                state.displayColumns = cfg.displayColumns || [];
                state.availableAttributes = cfg.availableAttributes || [];

                console.log('State updated:', state);

                updateAttributeLabel(state.attributeName);
                updateChartHeaders(state.attributeName);
                renderCards(state.summary);
                renderStatsTable(state.distribution);

                try {
                    charts.renderDistribution('idt-chart-dist', state.distribution, state.distChartType);
                } catch (e) {
                    console.error('Error rendering distribution chart:', e);
                }

                try {
                    charts.renderStatus('idt-chart-status', state.distribution, state.statusChartType);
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
        el.textContent = 'Categorising by identity attribute: ' + (attr || 'type');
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
        c.innerHTML =
            card('Total identities', s.totalIdentities, 'idt-c-neutral')
            + card('Active', s.activeIdentities, 'idt-c-green')
            + card('Inactive', s.inactiveIdentities, 'idt-c-red')
            + card('Identity types', (s.distributionByType || []).length, 'idt-c-purple');
    }

    function card(label, value, cls) {
        return ''
            + '<div class="idt-card idt-card-stat ' + cls + '">'
            + '<div class="idt-stat-label">' + esc(label) + '</div>'
            + '<div class="idt-stat-value">' + fmt(value) + '</div>'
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
        pageData.forEach(function (r) {
            var totalCount = r.totalCount || 1; // Prevent division by zero
            var activePercentage = r.activePercentage || 0;
            var inactivePercentage = 100 - activePercentage;
            
            // Create stacked bar chart visualization
            var barHtml = ''
                + '<div class="idt-bar-container">'
                + '<div class="idt-bar-active" style="width: ' + activePercentage + '%;" '
                + 'title="' + fmt(r.activeCount) + ' Active (' + activePercentage.toFixed(1) + '%)">'
                + (activePercentage >= 15 ? activePercentage.toFixed(0) + '%' : '')
                + '</div>'
                + '<div class="idt-bar-inactive" style="width: ' + inactivePercentage + '%;" '
                + 'title="' + fmt(r.inactiveCount) + ' Inactive (' + inactivePercentage.toFixed(1) + '%)">'
                + (inactivePercentage >= 15 ? inactivePercentage.toFixed(0) + '%' : '')
                + '</div>'
                + '</div>'
                + '<span class="idt-bar-label">' + fmt(r.activeCount) + ' / ' + fmt(r.inactiveCount) + '</span>';
            
            html += ''
                + '<tr data-type="' + esc(r.identityType) + '" class="idt-row-click">'
                + '<td>' + esc(r.identityType) + '</td>'
                + '<td class="idt-num">' + fmt(r.totalCount) + '</td>'
                + '<td class="idt-stats-bar">' + barHtml + '</td>'
                + '<td class="idt-num"><span class="idt-link">View</span></td>'
                + '</tr>';
        });
        tbody.innerHTML = html;

        tbody.querySelectorAll('.idt-row-click').forEach(function (tr) {
            tr.addEventListener('click', function () {
                var type = tr.getAttribute('data-type');
                selectType(type);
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
        var headerHtml = '<tr>';
        state.displayColumns.forEach(function (col, idx) {
            var hidden = state.visibleColumns.indexOf(col) < 0 ? ' style="display:none"' : '';
            headerHtml += '<th data-col-idx="' + idx + '"' + hidden + '>' + esc(formatColumnName(col)) + '</th>';
        });
        headerHtml += '</tr>';

        d.innerHTML =
            '<div class="idt-card idt-drill" id="idt-drill-card">'
            + '<div class="idt-card-header">'
            + '<h3>Drill-down: <span class="idt-c-blue-text">' + esc(t) + '</span></h3>'
            + '<div class="idt-drill-actions">'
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
            + '<button class="idt-btn idt-btn-small" id="idt-columns-btn" title="Select columns to display">📋 Columns</button>'
            + '<a class="idt-btn idt-btn-small" id="idt-export" href="#">Export CSV</a>'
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
                + '<span>Page <b>' + list.pageNumber + '</b> of <b>' + list.totalPages + '</b></span>';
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

        var tbody = document.getElementById('idt-drill-tbody');
        if (!list.identities || list.identities.length === 0) {
            tbody.innerHTML = '<tr><td colspan="' + state.displayColumns.length + '" class="idt-empty">No matching identities.</td></tr>';
        } else {
            var html = '';
            list.identities.forEach(function (id) {
                html += '<tr>';
                state.displayColumns.forEach(function (col, idx) {
                    var value = getIdentityFieldValue(id, col);
                    var hidden = state.visibleColumns.indexOf(col) < 0 ? ' style="display:none"' : '';
                    var cls = '';
                    if (col === 'status') {
                        var statusCls = value === 'Active' ? 'idt-badge-green' : 'idt-badge-red';
                        html += '<td data-col-idx="' + idx + '"' + hidden + '><span class="idt-badge ' + statusCls + '">' + esc(value) + '</span></td>';
                    } else if (col === 'name') {
                        html += '<td data-col-idx="' + idx + '" class="idt-mono"' + hidden + '>' + esc(value) + '</td>';
                    } else {
                        html += '<td data-col-idx="' + idx + '"' + hidden + '>' + esc(value) + '</td>';
                    }
                });
                html += '</tr>';
            });
            tbody.innerHTML = html;
        }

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

    function rebuildTableHeader() {
        var headerHtml = '<tr>';
        state.displayColumns.forEach(function (col, idx) {
            var hidden = state.visibleColumns.indexOf(col) < 0 ? ' style="display:none"' : '';
            headerHtml += '<th data-col-idx="' + idx + '"' + hidden + '>' + esc(formatColumnName(col)) + '</th>';
        });
        headerHtml += '</tr>';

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
        console.error('Identity Type Dashboard error:', err);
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
