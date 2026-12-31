// Yo'l turi → kengligi (metr) va trotuari bormi
export const ROAD = {
  motorway: [16, false], trunk: [16, true], primary: [14, true], secondary: [12, true], tertiary: [10, true],
  residential: [7, true], unclassified: [7, false], living_street: [6, false], service: [4.5, false],
  primary_link: [8, false], secondary_link: [8, false], tertiary_link: [7, false], trunk_link: [8, false],
  track: [4, false], pedestrian: [5, false],
};
// Tezlik cheklovi (km/soat): OSM'da maxspeed bo'lmasa — yo'l turiga qarab taxminiy qiymat
export const LIMIT = { motorway: 100, trunk: 70, primary: 70, secondary: 70, tertiary: 60, primary_link: 60, trunk_link: 60, track: 20, pedestrian: 10, secondary_link: 60, tertiary_link: 50, residential: 40, unclassified: 40, living_street: 20, service: 20 };
export const GREEN = new Set(['park', 'garden', 'grass', 'recreation_ground', 'pitch', 'stadium', 'cemetery', 'forest', 'orchard', 'wood', 'scrub']);
