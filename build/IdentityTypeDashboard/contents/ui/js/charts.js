/*
 * Identity Attribute Dashboard - chart helpers (MULTI-CHART + DARK MODE).
 *
 * Supports multiple chart types:
 *   Distribution chart (canvas 1): donut, pie, polarArea
 *   Status chart (canvas 2): bar (vertical), horizontalBar, stackedBar, line, area
 *
 * Charts auto-adapt to light/dark theme via CSS variable detection.
 */
(function (root) {
    'use strict';

    var distChart = null;
    var statusChart = null;

    // Vibrant palette
    var PALETTE = [
        '#378ADD', '#EF9F27', '#1D9E75', '#D85A30', '#7F77DD',
        '#D4537E', '#639922', '#185FA5', '#993556', '#854F0B',
        '#3C3489', '#3B6D11'
    ];

    function colors(n) {
        var out = [];
        for (var i = 0; i < n; i++) out.push(PALETTE[i % PALETTE.length]);
        return out;
    }

    function isDarkMode() {
        return document.documentElement.getAttribute('data-theme') === 'dark';
    }

    function themeColors() {
        var dark = isDarkMode();
        return {
            textPrimary:   dark ? '#f1f5f9' : '#1a202c',
            textSecondary: dark ? '#94a3b8' : '#64748b',
            border:        dark ? '#334155' : '#e2e8f0',
            gridLines:     dark ? '#1e293b' : '#f1f5f9',
            cardBorder:    dark ? '#1e293b' : '#ffffff',
            tooltipBg:     dark ? 'rgba(15, 23, 42, 0.95)' : 'rgba(26, 32, 44, 0.95)',
            active:        dark ? '#10b981' : '#1D9E75',
            inactive:      dark ? '#ef4444' : '#E24B4A'
        };
    }

    function commonTooltip(t) {
        return {
            backgroundColor: t.tooltipBg,
            padding: 12,
            cornerRadius: 8,
            titleFont: { size: 13, weight: '600' },
            bodyFont: { size: 12 },
            boxPadding: 4,
            displayColors: true
        };
    }

    function commonLegend(t) {
        return {
            position: 'bottom',
            labels: {
                boxWidth: 12,
                padding: 14,
                font: { size: 12, weight: '500' },
                color: t.textPrimary,
                usePointStyle: true,
                pointStyle: 'circle'
            }
        };
    }

    /* ==================================================================
       Distribution chart - shows the breakdown of identities by type
       Supports: donut, pie, polarArea
    ================================================================== */
    function renderDistribution(canvasId, data, chartType) {
        var ctx = document.getElementById(canvasId);
        if (!ctx) return;
        if (distChart) { distChart.destroy(); distChart = null; }

        var t = themeColors();
        var labels = data.map(function (d) { return d.identityType; });
        var totals = data.map(function (d) { return d.totalCount; });
        var palette = colors(labels.length);

        var type = chartType || 'doughnut';
        var config = {
            type: type === 'donut' ? 'doughnut' : type,
            data: {
                labels: labels,
                datasets: [{
                    data: totals,
                    backgroundColor: palette,
                    borderWidth: 3,
                    borderColor: t.cardBorder,
                    hoverOffset: 8
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                animation: {
                    animateRotate: true,
                    animateScale: type === 'polarArea',
                    duration: 800,
                    easing: 'easeOutQuart'
                },
                plugins: {
                    legend: commonLegend(t),
                    tooltip: {
                        backgroundColor: t.tooltipBg,
                        padding: 12,
                        cornerRadius: 8,
                        titleFont: { size: 13, weight: '600' },
                        bodyFont: { size: 12 },
                        callbacks: {
                            label: function (c) {
                                var sum = c.dataset.data.reduce(function (a, b) { return a + b; }, 0);
                                var val = c.parsed === undefined ? c.raw : c.parsed;
                                var pct = sum === 0 ? 0 : (val / sum * 100).toFixed(1);
                                return ' ' + c.label + ': ' + val.toLocaleString() + ' (' + pct + '%)';
                            }
                        }
                    }
                }
            }
        };

        if (type === 'doughnut' || type === 'donut') {
            config.options.cutout = '65%';
        }
        if (type === 'polarArea') {
            config.options.scales = {
                r: {
                    ticks: { color: t.textSecondary, backdropColor: 'transparent' },
                    grid: { color: t.gridLines },
                    angleLines: { color: t.gridLines }
                }
            };
        }

        distChart = new Chart(ctx, config);
    }

    /* ==================================================================
       Status chart - active vs inactive comparison
       Supports: bar (vertical), horizontalBar, stackedBar, line, area
    ================================================================== */
    function renderStatus(canvasId, data, chartType) {
        var ctx = document.getElementById(canvasId);
        if (!ctx) return;
        if (statusChart) { statusChart.destroy(); statusChart = null; }

        var t = themeColors();
        var labels    = data.map(function (d) { return d.identityType; });
        var actives   = data.map(function (d) { return d.activeCount; });
        var inactives = data.map(function (d) { return d.inactiveCount; });

        var type = chartType || 'bar';
        var config;

        if (type === 'line' || type === 'area') {
            config = {
                type: 'line',
                data: {
                    labels: labels,
                    datasets: [
                        {
                            label: 'Active',
                            data: actives,
                            borderColor: t.active,
                            backgroundColor: type === 'area'
                                ? hexToRgba(t.active, 0.3)
                                : 'transparent',
                            fill: type === 'area',
                            tension: 0.35,
                            borderWidth: 2.5,
                            pointBackgroundColor: t.active,
                            pointBorderColor: t.cardBorder,
                            pointBorderWidth: 2,
                            pointRadius: 5,
                            pointHoverRadius: 7
                        },
                        {
                            label: 'Inactive',
                            data: inactives,
                            borderColor: t.inactive,
                            backgroundColor: type === 'area'
                                ? hexToRgba(t.inactive, 0.3)
                                : 'transparent',
                            fill: type === 'area',
                            tension: 0.35,
                            borderWidth: 2.5,
                            pointBackgroundColor: t.inactive,
                            pointBorderColor: t.cardBorder,
                            pointBorderWidth: 2,
                            pointRadius: 5,
                            pointHoverRadius: 7
                        }
                    ]
                },
                options: lineOptions(t)
            };
        } else if (type === 'horizontalBar') {
            config = {
                type: 'bar',
                data: barData(labels, actives, inactives, t, false),
                options: barOptions(t, true, false)
            };
        } else if (type === 'stackedBar') {
            config = {
                type: 'bar',
                data: barData(labels, actives, inactives, t, false),
                options: barOptions(t, false, true)
            };
        } else {
            // Default: vertical bar
            config = {
                type: 'bar',
                data: barData(labels, actives, inactives, t, false),
                options: barOptions(t, false, false)
            };
        }

        statusChart = new Chart(ctx, config);
    }

    function barData(labels, actives, inactives, t, horizontal) {
        return {
            labels: labels,
            datasets: [
                {
                    label: 'Active',
                    data: actives,
                    backgroundColor: t.active,
                    borderRadius: 6,
                    borderSkipped: false,
                    barPercentage: 0.7,
                    categoryPercentage: 0.8
                },
                {
                    label: 'Inactive',
                    data: inactives,
                    backgroundColor: t.inactive,
                    borderRadius: 6,
                    borderSkipped: false,
                    barPercentage: 0.7,
                    categoryPercentage: 0.8
                }
            ]
        };
    }

    function barOptions(t, horizontal, stacked) {
        return {
            responsive: true,
            maintainAspectRatio: false,
            indexAxis: horizontal ? 'y' : 'x',
            animation: { duration: 800, easing: 'easeOutQuart' },
            plugins: {
                legend: commonLegend(t),
                tooltip: commonTooltip(t)
            },
            scales: {
                x: {
                    stacked: stacked,
                    ticks: {
                        precision: 0,
                        color: horizontal ? t.textSecondary : t.textPrimary,
                        font: { size: horizontal ? 11 : 12, weight: horizontal ? '400' : '500' }
                    },
                    grid: {
                        color: horizontal ? t.gridLines : 'transparent',
                        drawBorder: false,
                        display: horizontal
                    }
                },
                y: {
                    stacked: stacked,
                    beginAtZero: true,
                    ticks: {
                        precision: 0,
                        color: horizontal ? t.textPrimary : t.textSecondary,
                        font: { size: horizontal ? 12 : 11, weight: horizontal ? '500' : '400' }
                    },
                    grid: {
                        color: horizontal ? 'transparent' : t.gridLines,
                        drawBorder: false,
                        display: !horizontal
                    }
                }
            }
        };
    }

    function lineOptions(t) {
        return {
            responsive: true,
            maintainAspectRatio: false,
            animation: { duration: 800, easing: 'easeOutQuart' },
            plugins: {
                legend: commonLegend(t),
                tooltip: commonTooltip(t)
            },
            interaction: {
                mode: 'index',
                intersect: false
            },
            scales: {
                x: {
                    ticks: {
                        color: t.textPrimary,
                        font: { size: 12, weight: '500' }
                    },
                    grid: { display: false }
                },
                y: {
                    beginAtZero: true,
                    ticks: {
                        precision: 0,
                        color: t.textSecondary,
                        font: { size: 11 }
                    },
                    grid: {
                        color: t.gridLines,
                        drawBorder: false
                    }
                }
            }
        };
    }

    function hexToRgba(hex, alpha) {
        var r = parseInt(hex.slice(1, 3), 16);
        var g = parseInt(hex.slice(3, 5), 16);
        var b = parseInt(hex.slice(5, 7), 16);
        return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
    }

    // Public API
    root.IdentityTypeCharts = {
        renderDistribution: renderDistribution,
        renderStatus:       renderStatus,
        // Legacy aliases for backwards compatibility
        renderDonut: function (id, data) { renderDistribution(id, data, 'doughnut'); },
        renderBar:   function (id, data) { renderStatus(id, data, 'bar'); }
    };
}(typeof window !== 'undefined' ? window : this));
