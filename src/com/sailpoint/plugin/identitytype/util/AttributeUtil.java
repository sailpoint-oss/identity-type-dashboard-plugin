package com.sailpoint.plugin.identitytype.util;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

import sailpoint.object.Identity;
import sailpoint.object.ObjectAttribute;
import sailpoint.object.ObjectConfig;

/**
 * Utility to fetch available attributes from Identity object.
 */
public class AttributeUtil {

    /**
     * Get list of all available Identity attributes (non-silent, non-system, non-group-factory).
     * @return Sorted list of attribute names
     */
    public static List<String> getAvailableIdentityAttributes() {
        List<String> attrList = new ArrayList<String>();
        attrList.add("name"); // Always include 'name' as it's the unique identifier for identities

        try {
            ObjectConfig identityConfig = ObjectConfig.getObjectConfig(Identity.class);
            List<ObjectAttribute> objectAttrs = identityConfig.getObjectAttributes();

            for (ObjectAttribute objAttr : objectAttrs) {
                if (!objAttr.isSilent() && !objAttr.isGroupFactory() && !objAttr.isSystem()) {
                    if(!objAttr.getName().equalsIgnoreCase("softwareVersion") && !objAttr.getName().equalsIgnoreCase("administrator")) {
                    attrList.add(objAttr.getName());
                    }
                }
            }
            // Collections.sort(attrList);
        } catch (Exception e) {
            // Return empty list on error
        }
        return attrList;
    }
}
