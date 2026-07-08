package com.sailpoint.plugin.identitytype.dto;

import java.io.Serializable;
import java.util.List;

/**
 * Paged container for an identity drill-down list.
 */
public class IdentityListDTO implements Serializable {

    private static final long serialVersionUID = 1L;

    private String identityType;
    private String attributeName;
    private List<IdentityDetailDTO> identities;
    private int totalCount;
    private int pageNumber;
    private int pageSize;
    private List<String> displayColumns;

    public String getIdentityType() {
        return identityType;
    }

    public void setIdentityType(String v) {
        this.identityType = v;
    }

    public String getAttributeName() {
        return attributeName;
    }

    public void setAttributeName(String v) {
        this.attributeName = v;
    }

    public List<IdentityDetailDTO> getIdentities() {
        return identities;
    }

    public void setIdentities(List<IdentityDetailDTO> v) {
        this.identities = v;
    }

    public int getTotalCount() {
        return totalCount;
    }

    public void setTotalCount(int v) {
        this.totalCount = v;
    }

    public int getPageNumber() {
        return pageNumber;
    }

    public void setPageNumber(int v) {
        this.pageNumber = v;
    }

    public int getPageSize() {
        return pageSize;
    }

    public void setPageSize(int v) {
        this.pageSize = v;
    }

    public List<String> getDisplayColumns() {
        return displayColumns;
    }

    public void setDisplayColumns(List<String> v) {
        this.displayColumns = v;
    }

    public int getTotalPages() {
        return (pageSize <= 0) ? 0 : (totalCount + pageSize - 1) / pageSize;
    }
}
