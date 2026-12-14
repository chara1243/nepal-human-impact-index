# Nepal Human Impact Index (HII)

A Google Earth Engine (GEE) script that maps a **Human Impact Index** for Nepal by combining night-time lights, proximity to built-up areas, and cropland cover.

**Author:** Charan Bhattarai (2026)

## Method

| Component | Dataset | Resolution | Weight |
|---|---|---|---|
| Night-time lights | NOAA VIIRS DNB Monthly (VCMSLCFG), median of the year, log-scaled | ~500 m | 0.40 |
| Proximity to built-up areas | Copernicus CGLS-LC100 (2019), class 50, linear decay to 0 at 5 km | 100 m | 0.40 |
| Cropland fraction | Copernicus CGLS-LC100 (2019), `crops-coverfraction` | 100 m | 0.20 |

Permanent water (>50% cover) is masked out. All components are scaled to 0–1 before weighting.

```
HII = 0.40 * lights + 0.40 * urban_proximity + 0.20 * cropland
```

## Outputs
- Interactive map layer with legend
- National mean, median and 90th percentile of HII
- Area (km²) in four impact classes (low, moderate, high, very high)
- Optional, GeoTIFF export to Google Drive (100 m)

## How to run
1. Open the [GEE Code Editor](https://code.earthengine.google.com/) (free account required).
2. Copy the contents of `nepal_human_impact_index.js` into a new script.
3. Replace the study area line with a boundary you have access to, for example:
   ```javascript
   var nepal = ee.FeatureCollection('FAO/GAUL/2015/level0')
     .filter(ee.Filter.eq('ADM0_NAME', 'Nepal'));
   ```
4. Click **Run**. To export, open the **Tasks** tab and click **Run** on the export task.

## Parameters
Edit these at the top of the script: `YEAR`, `MAX_DIST_M`, `SCALE`, `VIS_MAX` and `WEIGHTS`.

## Limitations
- Weights, the 5 km decay distance and class thresholds are expert-chosen, not calibrated against field data.
- CGLS-LC100 land cover is from 2019, while lights use the year set in `YEAR`.
- This is a relative index, not a measure of ecological damage.

## Data sources
- NOAA VIIRS DNB Monthly Composites (Earth Observation Group, Colorado School of Mines)
- Buchhorn, M. et al. (2020). Copernicus Global Land Service: Land Cover 100 m. Zenodo.

## License
MIT, see [LICENSE](LICENSE).

## Citation
See [CITATION.cff](CITATION.cff). GitHub shows a "Cite this repository" button automatically.
