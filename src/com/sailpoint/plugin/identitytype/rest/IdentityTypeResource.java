/**
 * @author RAKESH VADNALA
 ** @version 1.1.0
 */

package com.sailpoint.plugin.identitytype.rest;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.Iterator;
import java.util.List;
import java.util.Map;

import jakarta.ws.rs.GET;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.core.StreamingOutput;

import org.apache.commons.logging.Log;
import org.apache.commons.logging.LogFactory;

import sailpoint.object.Filter;
import sailpoint.object.Identity;
import sailpoint.object.QueryOptions;
import sailpoint.rest.plugin.BasePluginResource;
import sailpoint.rest.plugin.RequiredRight;
import sailpoint.tools.GeneralException;
import sailpoint.tools.Util;

import com.sailpoint.plugin.identitytype.cache.DashboardCache;
import com.sailpoint.plugin.identitytype.dto.IdentityDetailDTO;
import com.sailpoint.plugin.identitytype.dto.IdentityListDTO;
import com.sailpoint.plugin.identitytype.dto.IdentitySummaryDTO;
import com.sailpoint.plugin.identitytype.dto.IdentityTypeStatsDTO;
import com.sailpoint.plugin.identitytype.util.CsvExporter;
import com.sailpoint.plugin.identitytype.util.AttributeUtil;

@Path("identityTypeDashboard")
public class IdentityTypeResource extends BasePluginResource {

    private static final Log log = LogFactory.getLog(IdentityTypeResource.class);

    public static final String PLUGIN_NAME = "IdentityTypeDashboard";

    /* ----- Setting keys (must match manifest.xml <Setting name="..."/>) ----- */
    private static final String SETTING_ATTRIBUTE = "identityTypeAttribute";
    private static final String SETTING_PAGE_SIZE = "pageSize";
    private static final String SETTING_CACHE_TTL = "cacheTtlSeconds";
    private static final String SETTING_INCLUDE_INACT = "includeInactiveByDefault";
    private static final String SETTING_MAX_EXPORT_ROWS = "maxExportRows";
    private static final String SETTING_DISPLAY_COLUMNS = "displayColumns";

    /* ----- Right required for any data-returning endpoint ----- */
    private static final String VIEW_RIGHT = "ViewIdentityAttributeDashboard";

    /* ----- Defensive bounds ----- */
    private static final int HARD_MAX_PAGE_SIZE = 500;

    @Override
    public String getPluginName() {
        return PLUGIN_NAME;
    }

    /* ====================================================================== */
    /* GET /summary */
    /* High-level stats: total / active / inactive plus per-type breakdown. */
    /* ====================================================================== */
    @GET
    @Path("summary")
    @Produces(MediaType.APPLICATION_JSON)
    @RequiredRight(VIEW_RIGHT)
    public IdentitySummaryDTO getSummary() throws GeneralException {

        String cacheKey = "summary";
        IdentitySummaryDTO cached = (IdentitySummaryDTO) DashboardCache.get(cacheKey);
        if (cached != null) {
            return cached;
        }

        String attrName = resolveAttributeName();
        boolean includeInactive = getSettingBoolSafe(SETTING_INCLUDE_INACT, true);

        IdentitySummaryDTO summary = new IdentitySummaryDTO();
        summary.setAttributeName(attrName);
        summary.setTotalIdentities(countIdentities(null, true));
        summary.setActiveIdentities(countIdentities(Filter.eq("inactive", false), true));
        summary.setInactiveIdentities(countIdentities(Filter.eq("inactive", true), true));
        summary.setDistributionByType(buildDistribution(attrName, includeInactive));

        DashboardCache.put(cacheKey, summary, cacheTtlMillis());
        return summary;
    }

    /* ====================================================================== */
    /* GET /distribution */
    /* Per-type stats only (used to drive the charts). */
    /* ====================================================================== */
    @GET
    @Path("distribution")
    @Produces(MediaType.APPLICATION_JSON)
    @RequiredRight(VIEW_RIGHT)
    public List<IdentityTypeStatsDTO> getDistribution() throws GeneralException {

        String cacheKey = "distribution";
        @SuppressWarnings("unchecked")
        List<IdentityTypeStatsDTO> cached = (List<IdentityTypeStatsDTO>) DashboardCache.get(cacheKey);
        if (cached != null) {
            return cached;
        }

        String attrName = resolveAttributeName();
        boolean includeInactive = getSettingBoolSafe(SETTING_INCLUDE_INACT, true);

        List<IdentityTypeStatsDTO> stats = buildDistribution(attrName, includeInactive);
        DashboardCache.put(cacheKey, stats, cacheTtlMillis());
        return stats;
    }

    /* ====================================================================== */
    /* GET /types */
    /* Distinct values for the configured attribute. */
    /* ====================================================================== */
    @GET
    @Path("types")
    @Produces(MediaType.APPLICATION_JSON)
    @RequiredRight(VIEW_RIGHT)
    public Map<String, Object> getTypes() throws GeneralException {

        String attrName = resolveAttributeName();
        List<String> types = listDistinctAttributeValues(attrName);

        Map<String, Object> result = new HashMap<String, Object>();
        result.put("attributeName", attrName);
        result.put("types", types);
        return result;
    }

    /* ====================================================================== */
    /* GET /types/{type}/identities?page=N&pageSize=M&status=active|inactive */
    /* Paged drill-down list for one identity type. */
    /* ====================================================================== */
    @GET
    @Path("types/{type}/identities")
    @Produces(MediaType.APPLICATION_JSON)
    @RequiredRight(VIEW_RIGHT)
    public IdentityListDTO getIdentitiesByType(@PathParam("type") String type, @QueryParam("page") Integer pageParam,
            @QueryParam("pageSize") Integer pageSizeParam, @QueryParam("status") String statusFilter)
            throws GeneralException {

        if (Util.isNullOrEmpty(type)) {
            throw new GeneralException("type path parameter is required");
        }

        int page = (pageParam == null || pageParam < 1) ? 1 : pageParam;
        int defaultPageSize = getSettingIntSafe(SETTING_PAGE_SIZE, 50);
        int pageSize = (pageSizeParam == null || pageSizeParam < 1) ? defaultPageSize
                : Math.min(pageSizeParam, HARD_MAX_PAGE_SIZE);

        String attrName = resolveAttributeName();
        Filter typeFilter = Filter.eq(attrName, type);
        Filter statusFilter2 = buildStatusFilter(statusFilter);
        Filter combined = (statusFilter2 == null) ? typeFilter : Filter.and(typeFilter, statusFilter2);

        QueryOptions countOpts = new QueryOptions();
        countOpts.add(combined);
        int totalCount = getContext().countObjects(Identity.class, countOpts);

        QueryOptions pageOpts = new QueryOptions();
        pageOpts.add(combined);
        pageOpts.setFirstRow((page - 1) * pageSize);
        pageOpts.setResultLimit(pageSize);
        pageOpts.addOrdering("name", true);

        // Get configured display columns (dynamic attributes)
        List<String> displayColumns = getConfiguredDisplayColumns();

        List<IdentityDetailDTO> rows = new ArrayList<IdentityDetailDTO>();
        Iterator<Identity> it = getContext().search(Identity.class, pageOpts);
        try {
            while (it != null && it.hasNext()) {
                rows.add(IdentityDetailDTO.from(it.next(), attrName, displayColumns));
            }
        } finally {
            Util.flushIterator(it);
        }

        IdentityListDTO result = new IdentityListDTO();
        result.setIdentityType(type);
        result.setAttributeName(attrName);
        result.setIdentities(rows);
        result.setTotalCount(totalCount);
        result.setPageNumber(page);
        result.setPageSize(pageSize);
        result.setDisplayColumns(displayColumns);
        return result;
    }

    /* ====================================================================== */
    /* GET /types/{type}/export?status=X&columns=col1,col2,... */
    /* Streamed CSV of all identities of the given type. */
    /* Supports dynamic column selection via 'columns' query parameter. */
    /* ====================================================================== */
    @GET
    @Path("types/{type}/export")
    @Produces("text/csv")
    @RequiredRight(VIEW_RIGHT)
    public Response exportIdentities(@PathParam("type") final String type,
            @QueryParam("status") final String statusFilter, @QueryParam("columns") final String columnsParam)
            throws GeneralException {

        if (Util.isNullOrEmpty(type)) {
            throw new GeneralException("type path parameter is required");
        }

        final String attrName = resolveAttributeName();
        final int maxRows = getSettingIntSafe(SETTING_MAX_EXPORT_ROWS, 50000);
        final Filter combined = combineTypeAndStatus(attrName, type, statusFilter);

        // Parse columns from comma-separated string and restrict to the
        // admin-configured allowlist so a caller cannot request arbitrary
        // identity attributes beyond what the dashboard is configured to show.
        final List<String> requestedColumns = parseColumnsParam(columnsParam);
        final List<String> allowedColumns = getConfiguredDisplayColumns();
        final List<String> exportColumns = restrictToAllowlist(requestedColumns, allowedColumns);

        StreamingOutput stream = new StreamingOutput() {
            public void write(java.io.OutputStream out) throws java.io.IOException {
                try {
                    // Pass the selected columns to CsvExporter if provided
                    if (exportColumns != null && !exportColumns.isEmpty()) {
                        CsvExporter.streamIdentities(getContext(), combined, attrName, maxRows, out, exportColumns);
                    } else {
                        // Fallback to default behavior if no columns specified
                        CsvExporter.streamIdentities(getContext(), combined, attrName, maxRows, out);
                    }
                } catch (GeneralException ge) {
                    throw new java.io.IOException(ge);
                }
            }
        };

        String fileName = "identities-" + safeFileName(type) + ".csv";
        return Response.ok(stream).header("Content-Disposition", "attachment; filename=\"" + fileName + "\"").build();
    }

    /* ====================================================================== */
    /* POST /refresh */
    /* Invalidates the in-memory cache so the next fetch re-queries IIQ. */
    /* ====================================================================== */
    @POST
    @Path("refresh")
    @Produces(MediaType.APPLICATION_JSON)
    @RequiredRight(VIEW_RIGHT)
    public Map<String, Object> refresh() {
        DashboardCache.clear();
        Map<String, Object> resp = new HashMap<String, Object>();
        resp.put("status", "ok");
        resp.put("timestamp", System.currentTimeMillis());
        return resp;
    }

    /* ====================================================================== */
    /* GET /config */
    /* Returns the current plugin settings (for the UI's config view). */
    /* ====================================================================== */
    @GET
    @Path("config")
    @Produces(MediaType.APPLICATION_JSON)
    @RequiredRight(VIEW_RIGHT)
    public Map<String, Object> getConfig() {
        Map<String, Object> cfg = new HashMap<String, Object>();
        cfg.put("identityTypeAttribute", getSettingStringSafe(SETTING_ATTRIBUTE, "type"));
        cfg.put("pageSize", getSettingIntSafe(SETTING_PAGE_SIZE, 50));
        cfg.put("cacheTtlSeconds", getSettingIntSafe(SETTING_CACHE_TTL, 300));
        cfg.put("includeInactiveByDefault", getSettingBoolSafe(SETTING_INCLUDE_INACT, true));
        cfg.put("maxExportRows", getSettingIntSafe(SETTING_MAX_EXPORT_ROWS, 50000));
        cfg.put("displayColumns", getConfiguredDisplayColumns());

        try {
            cfg.put("availableAttributes", AttributeUtil.getAvailableIdentityAttributes());
        } catch (Exception e) {
            log.warn("Failed to get available attributes", e);
            cfg.put("availableAttributes", new ArrayList<String>());
        }

        return cfg;
    }

    /* ====================================================================== */
    /* GET /health */
    /* Lightweight liveness check usable for monitoring. */
    /* ====================================================================== */
    @GET
    @Path("health")
    @Produces(MediaType.APPLICATION_JSON)
    @RequiredRight(VIEW_RIGHT)
    public Map<String, Object> health() {
        Map<String, Object> h = new HashMap<String, Object>();
        boolean healthy = true;
        String message = "ok";
        try {
            resolveAttributeName();
        } catch (Exception e) {
            healthy = false;
            message = e.getMessage();
        }
        h.put("status", healthy ? "healthy" : "unhealthy");
        h.put("plugin", PLUGIN_NAME);
        h.put("timestamp", System.currentTimeMillis());
        h.put("message", message);
        return h;
    }

    /* ====================================================================== */
    /* Override authorize() to deny access early if the user does not hold */
    /* the view right. @RequiredRight on individual methods provides defense- */
    /* in-depth. */
    /* ====================================================================== */

    public void authorize(sailpoint.authorization.Authorizer authorizer) throws GeneralException {
        // Default IIQ behaviour: SysAdmin always allowed; everyone else must
        // hold ViewIdentityTypeDashboard. The annotation on each method does
        // the heavy lifting; this is a safety net.
        super.authorize(authorizer);
    }
    /* ====================================================================== */
    /* PRIVATE HELPERS */
    /* ====================================================================== */

    /** Read the configured attribute name and fall back to "type". */
    private String resolveAttributeName() throws GeneralException {
        String attr = getSettingStringSafe(SETTING_ATTRIBUTE, "type");
        if (Util.isNullOrEmpty(attr)) {
            throw new GeneralException("Plugin setting 'identityTypeAttribute' is not configured. "
                    + "Open the plugin Configure dialog to set it.");
        }
        return attr;
    }

    /**
     * Get configured display columns, defaulting to the small set documented
     * in manifest.xml (name, displayName, email, status, department, manager)
     * if not set.
     */
    private List<String> getConfiguredDisplayColumns() {
        String setting = getSettingStringSafe(SETTING_DISPLAY_COLUMNS, "");
        List<String> cols = new ArrayList<String>();

        if (!setting.isEmpty()) {
            String[] parts = setting.split(",");
            for (String part : parts) {
                String trimmed = part.trim();
                if (!trimmed.isEmpty()) {
                    cols.add(trimmed);
                }
            }
        }

        // If no custom columns are configured, use the small default set
        // documented in manifest.xml. Auto-populating every available
        // attribute here would let the display (and export) surface data
        // the admin never explicitly approved.
        if (cols.isEmpty()) {
            cols.add("name");
            cols.add("displayName");
            cols.add("email");
            cols.add("status");
            cols.add("department");
            cols.add("manager");
        }

        return cols;
    }

    /**
     * Restrict a caller-requested column list to the admin-configured
     * allowlist (displayColumns / defaults), preserving the caller's
     * requested order. Falls back to the full allowlist when the caller did
     * not request specific columns.
     */
    private List<String> restrictToAllowlist(List<String> requested, List<String> allowed) {
        if (requested == null || requested.isEmpty()) {
            return allowed;
        }
        List<String> result = new ArrayList<String>();
        for (String col : requested) {
            if (allowed.contains(col)) {
                result.add(col);
            }
        }
        return result.isEmpty() ? allowed : result;
    }

    /** Builds the per-type distribution by iterating distinct values. */
    private List<IdentityTypeStatsDTO> buildDistribution(String attrName, boolean includeInactive)
            throws GeneralException {

        List<String> types = listDistinctAttributeValues(attrName);
        List<IdentityTypeStatsDTO> stats = new ArrayList<IdentityTypeStatsDTO>();

        for (String type : types) {
            Filter typeFilter = Filter.eq(attrName, type);

            int total = countIdentities(typeFilter, includeInactive);
            int active = countIdentities(Filter.and(typeFilter, Filter.eq("inactive", false)), true);
            int inactive = total - active;

            IdentityTypeStatsDTO row = new IdentityTypeStatsDTO();
            row.setIdentityType(type);
            row.setTotalCount(total);
            row.setActiveCount(active);
            row.setInactiveCount(inactive);
            row.setActivePercentage(total == 0 ? 0.0 : Math.round((active * 10000.0) / total) / 100.0);
            stats.add(row);
        }

        // Stable order: descending by total
        stats.sort(new Comparator<IdentityTypeStatsDTO>() {
            public int compare(IdentityTypeStatsDTO a, IdentityTypeStatsDTO b) {
                return Integer.compare(b.getTotalCount(), a.getTotalCount());
            }
        });
        return stats;
    }

    /** Project distinct non-null values of the configured attribute. */
    private List<String> listDistinctAttributeValues(String attrName) throws GeneralException {

        QueryOptions qo = new QueryOptions();
        qo.add(Filter.notnull(attrName));
        qo.setDistinct(true);
        qo.addOrdering(attrName, true);

        List<String> values = new ArrayList<String>();
        Iterator<Object[]> it = getContext().search(Identity.class, qo, attrName);
        try {
            while (it != null && it.hasNext()) {
                Object[] row = it.next();
                if (row != null && row.length > 0 && row[0] != null) {
                    String v = row[0].toString().trim();
                    if (!v.isEmpty()) {
                        values.add(v);
                    }
                }
            }
        } finally {
            Util.flushIterator(it);
        }
        return values;
    }

    /** Count identities matching the filter, optionally excluding inactives. */
    private int countIdentities(Filter f, boolean includeInactive) throws GeneralException {
        QueryOptions qo = new QueryOptions();
        if (f != null) {
            qo.add(f);
        }
        if (!includeInactive) {
            qo.add(Filter.eq("inactive", false));
        }
        return getContext().countObjects(Identity.class, qo);
    }

    /** Convert ?status=active|inactive into an IIQ Filter. */
    private Filter buildStatusFilter(String statusParam) {
        if (Util.isNullOrEmpty(statusParam)) {
            return null;
        }
        String s = statusParam.trim().toLowerCase();
        if ("active".equals(s)) {
            return Filter.eq("inactive", false);
        }
        if ("inactive".equals(s)) {
            return Filter.eq("inactive", true);
        }
        return null;
    }

    private Filter combineTypeAndStatus(String attrName, String type, String statusFilter) {
        Filter t = Filter.eq(attrName, type);
        Filter s = buildStatusFilter(statusFilter);
        return (s == null) ? t : Filter.and(t, s);
    }

    private long cacheTtlMillis() {
        int seconds = getSettingIntSafe(SETTING_CACHE_TTL, 300);
        return seconds <= 0 ? 0L : seconds * 1000L;
    }

    /** Parse columns parameter from comma-separated string into a list. */
    private List<String> parseColumnsParam(String columnsParam) {
        if (Util.isNullOrEmpty(columnsParam)) {
            return null;
        }

        List<String> cols = new ArrayList<String>();
        String[] parts = columnsParam.split(",");
        for (String part : parts) {
            String trimmed = part.trim();
            if (!trimmed.isEmpty()) {
                cols.add(trimmed);
            }
        }

        return cols.isEmpty() ? null : cols;
    }

    /* ----- Safe wrappers around BasePluginResource setting accessors ----- */

    private String getSettingStringSafe(String key, String dflt) {
        try {
            String v = getSettingString(key);
            return (v == null || v.isEmpty()) ? dflt : v;
        } catch (Exception e) {
            return dflt;
        }
    }

    private int getSettingIntSafe(String key, int dflt) {
        try {
            int v = getSettingInt(key);
            return v <= 0 ? dflt : v;
        } catch (Exception e) {
            return dflt;
        }
    }

    private boolean getSettingBoolSafe(String key, boolean dflt) {
        try {
            return getSettingBool(key);
        } catch (Exception e) {
            return dflt;
        }
    }

    private static String safeFileName(String s) {
        if (s == null)
            return "unknown";
        return s.replaceAll("[^A-Za-z0-9._-]", "_");
    }
}
