package com.sailpoint.plugin.identitytype.util;

import java.io.IOException;
import java.io.OutputStream;
import java.io.OutputStreamWriter;
import java.io.Writer;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;

import sailpoint.api.SailPointContext;
import sailpoint.object.Filter;
import sailpoint.object.Identity;
import sailpoint.object.QueryOptions;
import sailpoint.tools.GeneralException;
import sailpoint.tools.Util;

/**
 * Streams identity rows to an OutputStream as CSV. Memory-safe: iterates the
 * IIQ result set and writes one row at a time, no full result-set buffering.
 *
 * CSV format follows RFC 4180: 
 * - comma separator 
 * - CRLF line breaks 
 * - fields containing comma, double-quote or newline are wrapped in quotes 
 * - embedded double-quotes are escaped by doubling
 * 
 * Supports both static column export (default) and dynamic column export
 * based on a specified column list.
 */
public final class CsvExporter {

    private static final String[] HEADERS = { "name", "displayName", "firstName", "lastName", "email", "department",
            "manager", "identityType", "status" };

    private CsvExporter() {
        /* utility */ 
    }

    /**
     * Stream identities with default columns (for backward compatibility).
     * Uses the standard set of columns: name, displayName, firstName, lastName, email, department, manager, identityType, status
     */
    public static void streamIdentities(SailPointContext ctx, Filter filter, String typeAttribute, int maxRows,
            OutputStream out) throws GeneralException {
        
        // Use default columns for backward compatibility
        List<String> defaultCols = new ArrayList<String>();
        for (String h : HEADERS) {
            defaultCols.add(h);
        }
        
        streamIdentities(ctx, filter, typeAttribute, maxRows, out, defaultCols);
    }

    /**
     * Stream identities with dynamically specified columns.
     * Allows caller to specify which columns to include in the export.
     */
    public static void streamIdentities(SailPointContext ctx, Filter filter, String typeAttribute, int maxRows,
            OutputStream out, List<String> columnOrder) throws GeneralException {

        // Use UTF-8 BOM so Excel opens the file with the right charset.
        try {
            out.write(0xEF);
            out.write(0xBB);
            out.write(0xBF);
        } catch (IOException io) {
            throw new GeneralException("Failed writing CSV BOM", io);
        }

        Writer w = new OutputStreamWriter(out, StandardCharsets.UTF_8);
        try {
            // Write headers in the order specified
            String[] headerArray = columnOrder.toArray(new String[0]);
            writeRow(w, headerArray);

            QueryOptions qo = new QueryOptions();
            if (filter != null)
                qo.add(filter);
            qo.addOrdering("name", true);
            if (maxRows > 0)
                qo.setResultLimit(maxRows);

            Iterator<Identity> it = ctx.search(Identity.class, qo);
            try {
                while (it != null && it.hasNext()) {
                    Identity id = it.next();
                    
                    // Build row based on selected columns
                    String[] rowValues = new String[columnOrder.size()];
                    for (int i = 0; i < columnOrder.size(); i++) {
                        rowValues[i] = getIdentityFieldValue(id, columnOrder.get(i), typeAttribute);
                    }
                    
                    writeRow(w, rowValues);

                    // periodic flush so a slow client gets data sooner
                    if (it.hasNext())
                        w.flush();
                }
            } finally {
                Util.flushIterator(it);
            }
            w.flush();
        } catch (IOException io) {
            throw new GeneralException("Failed writing CSV body", io);
        }
    }

    /**
     * Get the value of an identity field by name. Supports both standard fields
     * and custom attributes. Properly handles boolean and falsy values.
     */
    private static String getIdentityFieldValue(Identity id, String fieldName, String typeAttribute) {
        if ("name".equals(fieldName)) {
            return id.getName();
        }
        if ("displayName".equals(fieldName)) {
            return id.getDisplayName();
        }
        if ("firstName".equals(fieldName)) {
            return id.getFirstname();
        }
        if ("lastName".equals(fieldName)) {
            return id.getLastname();
        }
        if ("email".equals(fieldName)) {
            return id.getEmail();
        }
        if ("department".equals(fieldName)) {
            return safeAttr(id, "department");
        }
        if ("manager".equals(fieldName)) {
            return id.getManager() != null ? id.getManager().getDisplayableName() : null;
        }
        if ("status".equals(fieldName)) {
            return id.isInactive() ? "Inactive" : "Active";
        }
        if ("inactive".equals(fieldName)) {
            // Handle the inactive boolean attribute
            return id.isInactive() ? "true" : "false";
        }
        if ("identityType".equals(fieldName)) {
            return typeAttribute != null ? safeAttr(id, typeAttribute) : null;
        }
        
        // For any custom attribute
        Object attrValue = null;
        try {
            attrValue = id.getAttribute(fieldName);
        } catch (Exception e) {
            return null;
        }
        
        if (attrValue == null) {
            return null;
        }
        
        // Handle boolean values properly
        if (attrValue instanceof Boolean) {
            return ((Boolean) attrValue) ? "true" : "false";
        }
        
        return attrValue.toString();
    }

    private static String safeAttr(Identity id, String name) {
        try {
            Object v = id.getAttribute(name);
            return (v == null) ? null : v.toString();
        } catch (Exception e) {
            return null;
        }
    }

    private static void writeRow(Writer w, String[] cells) throws IOException {
        for (int i = 0; i < cells.length; i++) {
            if (i > 0)
                w.write(',');
            w.write(escape(cells[i]));
        }
        w.write("\r\n");
    }

    private static String escape(String s) {
        if (s == null)
            return "";
        s = sanitizeFormulaPrefix(s);
        boolean needsQuotes = s.indexOf(',') >= 0 || s.indexOf('"') >= 0 || s.indexOf('\n') >= 0
                || s.indexOf('\r') >= 0;
        if (!needsQuotes)
            return s;
        return "\"" + s.replace("\"", "\"\"") + "\"";
    }

    /**
     * Prefix values that would be interpreted as formulas by Excel/Sheets
     * (leading =, +, -, @, tab, or CR) with a single quote so they render as
     * plain text instead of executing as a formula.
     */
    private static String sanitizeFormulaPrefix(String s) {
        if (s.isEmpty())
            return s;
        char c = s.charAt(0);
        if (c == '=' || c == '+' || c == '-' || c == '@' || c == '\t' || c == '\r') {
            return "'" + s;
        }
        return s;
    }
}
