package com.sailpoint.plugin.identitytype.dto;

import java.io.Serializable;

/**
 * Per-identity-type statistics row.
 */
public class IdentityTypeStatsDTO implements Serializable {

    private static final long serialVersionUID = 1L;

    private String identityType;
    private int totalCount;
    private int activeCount;
    private int inactiveCount;
    private double activePercentage;

    public String getIdentityType() {
        return identityType;
    }

    public void setIdentityType(String v) {
        this.identityType = v;
    }

    public int getTotalCount() {
        return totalCount;
    }

    public void setTotalCount(int v) {
        this.totalCount = v;
    }

    public int getActiveCount() {
        return activeCount;
    }

    public void setActiveCount(int v) {
        this.activeCount = v;
    }

    public int getInactiveCount() {
        return inactiveCount;
    }

    public void setInactiveCount(int v) {
        this.inactiveCount = v;
    }

    public double getActivePercentage() {
        return activePercentage;
    }

    public void setActivePercentage(double v) {
        this.activePercentage = v;
    }
}
