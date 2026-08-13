var url = SailPoint.CONTEXT_PATH + "/plugins/pluginPage.jsf?pn=IdentityTypeDashboard";

jQuery(document).ready(function () {
  jQuery('ul.navbar-right li:first').before(
    '<li class="dropdown">' +
      ' <a href="' + url + '" tabindex="0" role="menuitem" title="Identity Attribute Dashboard">' +
      ' <i role="presenation" class="fa fa-bar-chart fa-lg"></i>' +
      ' </a>' +
      '</li>',
  );
});