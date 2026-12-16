Place Chart.js v4.x (UMD bundle) here as `chart.umd.min.js`.

Download from:
  https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js

The plugin's `page.xhtml` references it via:
  <h:outputScript library="IdentityTypeDashboard" name="js/vendor/chart.umd.min.js"/>

If your IIQ environment allows CDN loading, you can instead remove that
<h:outputScript> tag and add a plain <script src="https://cdn.jsdelivr.net/..."/>
tag. Bundling it locally is preferred for air-gapped deployments and for
deterministic builds.

License: MIT. See LICENSE-chart.js.txt in this folder; keep it with the bundle.
