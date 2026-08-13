package com.sailpoint.plugin.identitytype.dto;

import java.io.Serializable;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import sailpoint.object.Identity;

/**
 * One row in the drill-down identity list.
 */
public class IdentityDetailDTO implements Serializable {

    private static final long serialVersionUID = 1L;

    private String id;
    private String name;
    private String displayName;
    private String firstName;
    private String lastName;
    private String email;
    private String department;
    private String manager;
    private String identityType;
    private boolean inactive;
    private Map<String, String> attributes;

    public String getId() {
        return id;
    }

    public void setId(String v) {
        this.id = v;
    }

    public String getName() {
        return name;
    }

    public void setName(String v) {
        this.name = v;
    }

    public String getDisplayName() {
        return displayName;
    }

    public void setDisplayName(String v) {
        this.displayName = v;
    }

    public String getFirstName() {
        return firstName;
    }

    public void setFirstName(String v) {
        this.firstName = v;
    }

    public String getLastName() {
        return lastName;
    }

    public void setLastName(String v) {
        this.lastName = v;
    }

    public String getEmail() {
        return email;
    }

    public void setEmail(String v) {
        this.email = v;
    }

    public String getDepartment() {
        return department;
    }

    public void setDepartment(String v) {
        this.department = v;
    }

    public String getManager() {
        return manager;
    }

    public void setManager(String v) {
        this.manager = v;
    }

    public String getIdentityType() {
        return identityType;
    }

    public void setIdentityType(String v) {
        this.identityType = v;
    }

    public boolean isInactive() {
        return inactive;
    }

    public void setInactive(boolean v) {
        this.inactive = v;
    }

    public Map<String, String> getAttributes() {
        return attributes;
    }

    public void setAttributes(Map<String, String> v) {
        this.attributes = v;
    }

    public String getStatus() {
        return inactive ? "Inactive" : "Active";
    }

    /**
     * Build a DTO from an IIQ Identity. Pulls common fields and the configured type
     * attribute. Manager is resolved by name to avoid leaking the full Identity
     * object graph in JSON.
     */
    public static IdentityDetailDTO from(Identity id, String typeAttribute) {
        return from(id, typeAttribute, null);
    }

    /**
     * Build a DTO from an IIQ Identity with configurable dynamic attributes.
     * 
     * @param id             The Identity object
     * @param typeAttribute  The attribute name to use as identity type
     * @param displayColumns List of additional attribute names to fetch and include
     */
    public static IdentityDetailDTO from(Identity id, String typeAttribute, List<String> displayColumns) {
        IdentityDetailDTO dto = new IdentityDetailDTO();
        if (id == null)
            return dto;

        dto.setId(id.getId());
        dto.setName(id.getName());
        dto.setDisplayName(id.getDisplayName());
        dto.setFirstName(id.getFirstname());
        dto.setLastName(id.getLastname());
        dto.setEmail(id.getEmail());
        dto.setInactive(id.isInactive());

        try {
            Object dept = id.getAttribute("department");
            if (dept != null)
                dto.setDepartment(dept.toString());
        } catch (Exception ignore) {
            /* attribute may not exist */ }

        try {
            if (id.getManager() != null) {
                dto.setManager(id.getManager().getDisplayableName());
            }
        } catch (Exception ignore) {
            /* manager may not be resolvable */ }

        if (typeAttribute != null) {
            try {
                Object v = id.getAttribute(typeAttribute);
                if (v != null)
                    dto.setIdentityType(v.toString());
            } catch (Exception ignore) {
                /* attribute may not exist */ }
        }

        // Populate dynamic attributes if provided
        if (displayColumns != null && !displayColumns.isEmpty()) {
            Map<String, String> attrs = new HashMap<String, String>();
            for (String attrName : displayColumns) {
                try {
                    Object val = id.getAttribute(attrName);
                    if (val != null) {
                        attrs.put(attrName, val.toString());
                    } else {
                        attrs.put(attrName, "");
                    }
                } catch (Exception e) {
                    attrs.put(attrName, "");
                }
            }
            dto.setAttributes(attrs);
        }

        return dto;
    }
}
