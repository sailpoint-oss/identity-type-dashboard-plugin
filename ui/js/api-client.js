/*
 * Identity Attribute Dashboard - REST API client.
 *
 * Wraps fetch() with IIQ-aware defaults:
 *   - reads the REST base URL from window.IDT_REST_BASE (set in page.xhtml)
 *   - adds the X-XSRF-TOKEN header for POSTs when PluginHelper provides one
 *   - always sends credentials so the IIQ session cookie travels along
 *
 * All endpoints documented here map 1:1 with methods on
 * com.sailpoint.plugin.identitytype.rest.IdentityTypeResource.
 */
(function (root) {
    'use strict';

    // function base() {
    //     return root.IDT_REST_BASE || '/identityiq/plugin/rest/identityTypeDashboard';
    // }

    function base() {
        // Dynamically detect context path (e.g., /sailpoint or /identityiq)
        var contextPath = window.location.pathname.split('/')[1]; // Gets 'sailpoint' or 'identityiq'
        var defaultBase = '/' + contextPath + '/plugin/rest/identityTypeDashboard';
        return root.IDT_REST_BASE || defaultBase;
    }

    function csrfToken() {
        if (typeof PluginHelper !== 'undefined' && PluginHelper.getCsrfToken) {
            try { return PluginHelper.getCsrfToken(); } catch (e) { return null; }
        }
        return null;
    }

    function readCsrfFromCookie() {
        // IIQ 8.4 sets XSRF-TOKEN and/or CSRF-TOKEN as readable cookies
        var names = ['XSRF-TOKEN', 'CSRF-TOKEN'];
        for (var i = 0; i < names.length; i++) {
            var m = document.cookie.match(
                new RegExp('(?:^|;\\s*)' + names[i] + '=([^;]+)')
            );
            if (m) return decodeURIComponent(m[1]);
        }
        return null;
    }

    function request(method, path, body) {
        var url = base() + path;
        var opts = {
            method: method,
            credentials: 'same-origin',
            headers: { 'Accept': 'application/json' }
        };
        var token = csrfToken();
        if (token) opts.headers['X-XSRF-TOKEN'] = token;
        if (body !== undefined) {
            opts.headers['Content-Type'] = 'application/json';
            opts.body = JSON.stringify(body);
        }

        return fetch(url, opts).then(function (res) {
            if (!res.ok) {
                return res.text().then(function (txt) {
                    throw new Error('HTTP ' + res.status + ': ' + (txt || res.statusText));
                });
            }
            // Some endpoints (refresh) return JSON; export returns text/csv.
            var ct = res.headers.get('content-type') || '';
            if (ct.indexOf('application/json') >= 0) {
                return res.json();
            }
            return res.text();
        });
    }

     var api = {
        getSummary:      function ()  { return request('GET', '/summary'); },
        getDistribution: function ()  { return request('GET', '/distribution'); },
        getTypes:        function ()  { return request('GET', '/types'); },
        getConfig:       function ()  { return request('GET', '/config'); },
        getHealth:       function ()  { return request('GET', '/health'); },
        refresh:         function ()  { return request('POST', '/refresh'); },

        getIdentitiesByType: function (type, page, pageSize, status) {
            var qp = [];
            if (page)     qp.push('page='     + encodeURIComponent(page));
            if (pageSize) qp.push('pageSize=' + encodeURIComponent(pageSize));
            if (status)   qp.push('status='   + encodeURIComponent(status));
            var qs = qp.length ? ('?' + qp.join('&')) : '';
            return request('GET',
                '/types/' + encodeURIComponent(type) + '/identities' + qs);
        },

        downloadCsv: function (type, status, columns) {
            var qp = [];
            if (status) qp.push('status=' + encodeURIComponent(status));
            if (columns && columns.length > 0) {
                qp.push('columns=' + encodeURIComponent(columns.join(',')));
            }
            var qs = qp.length ? ('?' + qp.join('&')) : '';
            var url = base() + '/types/' + encodeURIComponent(type) + '/export' + qs;

            var headers = { 'Accept': 'text/csv,*/*' };
            var token = csrfToken();
            if (token) {
                headers['X-CSRF-TOKEN']  = token;
                headers['X-XSRF-TOKEN'] = token;
            }

            return fetch(url, { method: 'GET', credentials: 'same-origin', headers: headers })
                .then(function (res) {
                    if (!res.ok) throw new Error('Export failed: HTTP ' + res.status);
                    return res.blob();
                })
                .then(function (blob) {
                    var filename = 'identities-'
                        + type.replace(/[^a-z0-9]/gi, '_') + '.csv';
                    var a   = document.createElement('a');
                    var obj = URL.createObjectURL(blob);
                    a.href     = obj;
                    a.download = filename;
                    document.body.appendChild(a);
                    a.click();
                    setTimeout(function () {
                        document.body.removeChild(a);
                        URL.revokeObjectURL(obj);
                    }, 150);
                });
        },

        // Legacy URL helper (kept for backwards compat, not used for download)
        exportUrl: function (type, status) {
            var qs = status ? ('?status=' + encodeURIComponent(status)) : '';
            return base() + '/types/' + encodeURIComponent(type) + '/export' + qs;
        }
    };

    root.IdentityTypeApi = api;
}(typeof window !== 'undefined' ? window : this));
