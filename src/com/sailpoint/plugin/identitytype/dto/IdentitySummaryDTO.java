package com.sailpoint.plugin.identitytype.dto;

import java.io.Serializable;
import java.util.List;

/**
 * Top-level summary DTO returned by GET /summary. Serialized to JSON by the
 * JAX-RS provider configured by IdentityIQ.
 */
public class IdentitySummaryDTO implements Serializable {

    private static final long serialVersionUID = 1L;

    private String attributeName;
    private int totalIdentities;
    private int activeIdentities;
    private int inactiveIdentities;
    private List<IdentityTypeStatsDTO> distributionByType;

    public String getAttributeName() {
        return attributeName;
    }

    public void setAttributeName(String v) {
        this.attributeName = v;
    }

    public int getTotalIdentities() {
        return totalIdentities;
    }

    public void setTotalIdentities(int v) {
        this.totalIdentities = v;
    }

    public int getActiveIdentities() {
        return activeIdentities;
    }

    public void setActiveIdentities(int v) {
        this.activeIdentities = v;
    }

    public int getInactiveIdentities() {
        return inactiveIdentities;
    }

    public void setInactiveIdentities(int v) {
        this.inactiveIdentities = v;
    }

    public List<IdentityTypeStatsDTO> getDistributionByType() {
        return distributionByType;
    }

    public void setDistributionByType(List<IdentityTypeStatsDTO> v) {
        this.distributionByType = v;
    }
}
