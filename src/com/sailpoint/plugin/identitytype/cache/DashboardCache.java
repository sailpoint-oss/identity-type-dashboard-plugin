package com.sailpoint.plugin.identitytype.cache;

import java.util.concurrent.ConcurrentHashMap;

/**
 * Tiny thread-safe in-memory cache with per-entry TTL.
 *
 * Lifetime is the lifetime of the plugin classloader; no external store is
 * involved. Good enough for dashboard summaries; not appropriate for data
 * that must survive an app server restart.
 *
 * Why not use the IIQ CacheService? The plugin classloader is unloaded on
 * uninstall, so anything we put in IIQ's global cache would survive past
 * uninstall and could cause ClassCastException for the next plugin version.
 * Keeping the cache scoped to this classloader avoids that.
 */
public final class DashboardCache {

    private static final ConcurrentHashMap<String, Entry> store =
        new ConcurrentHashMap<String, Entry>();

    private DashboardCache() { /* utility */ }

    private static final class Entry {
        final Object value;
        final long   expiresAtMillis; // 0 = never expires

        Entry(Object value, long expiresAtMillis) {
            this.value = value;
            this.expiresAtMillis = expiresAtMillis;
        }

        boolean isExpired() {
            return expiresAtMillis > 0 && System.currentTimeMillis() > expiresAtMillis;
        }
    }

    public static Object get(String key) {
        Entry e = store.get(key);
        if (e == null) return null;
        if (e.isExpired()) {
            store.remove(key, e);
            return null;
        }
        return e.value;
    }

    public static void put(String key, Object value, long ttlMillis) {
        if (key == null || value == null) return;
        long expiresAt = (ttlMillis <= 0) ? 0L : System.currentTimeMillis() + ttlMillis;
        store.put(key, new Entry(value, expiresAt));
    }

    public static void clear() {
        store.clear();
    }

    public static int size() {
        return store.size();
    }
}
