package com.sailpoint.plugin.identitytype.rest;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;

import org.junit.Test;

/**
 * Sanity tests that don't require an IIQ context.
 *
 * Full integration tests need a running IIQ server, so they live in a
 * separate project (or are run from inside IIQ via BeanShell rules).
 * The tests here only cover the bits we can exercise in isolation -
 * mostly DTO conversions and the cache.
 */
public class IdentityTypeResourceTest {

    @Test
    public void pluginNameMatchesManifest() {
        IdentityTypeResource r = new IdentityTypeResource();
        // Plugin name must match the <Plugin name="..."> in manifest.xml
        // because BasePluginResource uses it to find plugin settings.
        assertEquals("IdentityTypeDashboard", r.getPluginName());
    }

    @Test
    public void resourceInstantiatesWithoutContext() {
        // The class must be instantiable without an IIQ context, otherwise
        // the JAX-RS framework cannot construct it per-request.
        IdentityTypeResource r = new IdentityTypeResource();
        assertNotNull(r);
    }
}
