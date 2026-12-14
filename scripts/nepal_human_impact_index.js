// =====================================================
// Human Impact Index (HII) – Nepal
// Components: night-time lights, built-up proximity, cropland
// All inputs are natively 100–500 m (no heavy 10 m aggregation).
// =====================================================

// ---------- Parameters ----------
var YEAR       = 2024;    // lights year
var MAX_DIST_M = 5000;    // distance beyond which urban influence = 0
var SCALE      = 100;     // analysis resolution (m) = native CGLS-LC100
var VIS_MAX    = 0.8;     // display stretch (index rarely reaches 1)
var WEIGHTS = {lights: 0.40, urbanProx: 0.40, cropland: 0.20};

// Sanity check: weights must sum to 1
if (Math.abs(WEIGHTS.lights + WEIGHTS.urbanProx + WEIGHTS.cropland - 1) > 1e-9) {
  throw new Error('WEIGHTS must sum to 1');
}

// ---------- Study area ----------
var nepal = ee.FeatureCollection('projects/mygeepr/assets/Nepal');
var geom  = nepal.geometry();
Map.centerObject(nepal, 7);

// ---------- 1. Night-time lights ----------
var lightsCol = ee.ImageCollection('NOAA/VIIRS/DNB/MONTHLY_V1/VCMSLCFG')
  .filterDate(YEAR + '-01-01', (YEAR + 1) + '-01-01')
  .select('avg_rad');

// If this prints 0, the chosen YEAR has no data yet -> lower YEAR
print('Number of VIIRS monthly images used:', lightsCol.size());

var lights = lightsCol.median()
  .max(0)                       // remove negative radiance noise
  .resample('bilinear');        // avoid blocky 500 m pixels

// Log-scale: radiance is extremely skewed (Kathmandu >> everywhere else)
var lightsNorm = lights.add(1).log()
  .divide(ee.Number(61).log())  // ln(1+rad) / ln(1+60)
  .clamp(0, 1)
  .rename('lights');

// ---------- 2. Land cover (Copernicus CGLS-LC100, native 100 m) ----------
var lc = ee.Image('COPERNICUS/Landcover/100m/Proba-V-C3/Global/2019');
// print('LC bands:', lc.bandNames());   // uncomment to inspect band names

var urban = lc.select('discrete_classification').eq(50).unmask(0);   // Built-up

var croplandFrac = lc.select('crops-coverfraction')   // <- correct band name
  .divide(100)
  .unmask(0)
  .rename('cropland');

var permWater = lc.select('water-permanent-coverfraction').gt(50).unmask(0);

// Fix the grid at 100 m so distance-in-pixels is identical at every zoom level
var proj = lc.select('discrete_classification').projection();
urban = urban.reproject(proj);

// ---------- 3. Proximity to built-up areas ----------
// fastDistanceTransform: distance from each non-zero pixel to nearest ZERO pixel
// -> feed it the inverse of the urban mask.
var distMetres = urban.not()
  .fastDistanceTransform(64)      // search radius in pixels (64 px = 6.4 km)
  .sqrt()                         // output is squared pixels
  .multiply(SCALE)                // pixels -> metres
  .rename('dist_m');

// 1 at urban edge, 0 at >= MAX_DIST_M (linear decay)
var urbanProx = ee.Image(1)
  .subtract(distMetres.divide(MAX_DIST_M))
  .clamp(0, 1)
  .rename('urban_prox');

// ---------- 4. Human Impact Index ----------
var hii = lightsNorm.multiply(WEIGHTS.lights)
  .add(urbanProx.multiply(WEIGHTS.urbanProx))
  .add(croplandFrac.multiply(WEIGHTS.cropland))
  .updateMask(permWater.not())    // exclude rivers/lakes from the index
  .rename('HII')
  .clip(geom);

// ---------- 5. Visualisation ----------
var palette = ['#1a9850', '#a6d96a', '#ffffbf', '#fdae61', '#f46d43', '#d73027'];
var vis = {min: 0, max: VIS_MAX, palette: palette};

Map.addLayer(hii, vis, 'Human Impact Index');
Map.addLayer(lightsNorm.clip(geom), {min: 0, max: 1}, 'Lights (normalised)', false);
Map.addLayer(urbanProx.clip(geom), {min: 0, max: 1}, 'Urban proximity', false);
Map.addLayer(croplandFrac.clip(geom), {min: 0, max: 1}, 'Cropland fraction', false);
Map.addLayer(nepal.style({color: 'black', fillColor: '00000000', width: 1.5}), {}, 'Nepal boundary');

// ---------- 6. Legend ----------
var legend = ui.Panel({style: {position: 'bottom-left', padding: '8px 12px'}});
legend.add(ui.Label('Human Impact Index', {fontWeight: 'bold', margin: '0 0 4px 0'}));

legend.add(ui.Thumbnail({
  image: ee.Image.pixelLonLat().select(0),
  params: {bbox: [0, 0, 1, 0.1], dimensions: '200x14', format: 'png',
           min: 0, max: 1, palette: palette},
  style: {stretch: 'horizontal', margin: '0 0 2px 0'}
}));

legend.add(ui.Panel({
  widgets: [ui.Label('0 (low)'), ui.Label(VIS_MAX + '+ (high)', {margin: '8px 0 0 100px'})],
  layout: ui.Panel.Layout.flow('horizontal')
}));
Map.add(legend);

// ---------- 7. Summary statistics ----------
var stats = hii.reduceRegion({
  reducer: ee.Reducer.mean().combine(ee.Reducer.percentile([50, 90]), '', true),
  geometry: geom,
  scale: 500,
  maxPixels: 1e10,
  bestEffort: true,
  tileScale: 4
});
print('HII summary (national)', stats);

// Area (km²) in four impact classes
var classes = ee.Image(1)
  .where(hii.gte(0.15), 2)
  .where(hii.gte(0.30), 3)
  .where(hii.gte(0.50), 4)
  .updateMask(hii.mask())
  .rename('class');

var areaByClass = ee.Image.pixelArea().divide(1e6).addBands(classes).reduceRegion({
  reducer: ee.Reducer.sum().group({groupField: 1, groupName: 'class'}),
  geometry: geom,
  scale: 500,
  maxPixels: 1e10,
  bestEffort: true,
  tileScale: 4
});
print('Area (km²) by class  [1=Low <0.15, 2=Moderate, 3=High, 4=Very high >=0.50]', areaByClass);

// ---------- 8. Export (optional) ----------
Export.image.toDrive({
  image: hii.toFloat(),
  description: 'Nepal_HII_' + YEAR,
  folder: 'GEE_exports',
  region: geom,
  scale: SCALE,
  crs: 'EPSG:4326',
  maxPixels: 1e10
});
