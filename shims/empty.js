// Stand-in for Node/web-only modules pulled in by geotiff (worker pool, fs, http).
// CrewOps decodes GeoTIFFs on the JS thread without a pool, so these are never called.
module.exports = {};
