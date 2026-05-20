/**
 * Preset ladders for GelWarp (PAGE Gel Analyzer)
 */

const MARKER_LADDERS = [
  {
    id: "biorad_precision_plus_unstained",
    name: "Bio-Rad Precision Plus Unstained",
    description: "Standard unstained ladder with 10 bands from 10 to 250 kDa",
    weights: [250, 150, 100, 75, 50, 37, 25, 20, 15, 10]
  },
  {
    id: "pageruler_prestained",
    name: "Thermo PageRuler Prestained",
    description: "Prestained ladder with 10 bands from 10 to 170 kDa",
    weights: [170, 130, 95, 72, 55, 43, 34, 26, 17, 10]
  },
  {
    id: "pageruler_unstained",
    name: "Thermo PageRuler Unstained",
    description: "Unstained ladder with 10 bands from 10 to 120 kDa",
    weights: [120, 85, 60, 50, 40, 30, 25, 20, 15, 10]
  },
  {
    id: "neb_broad_range",
    name: "NEB Broad Range Protein Marker",
    description: "Broad range marker with 12 bands from 6.5 to 212 kDa",
    weights: [212, 158, 116, 97.2, 66.4, 55.6, 42.7, 34.6, 27, 20, 14.3, 6.5]
  }
];

// LocalStorage Integration for Custom Ladders
function loadCustomLadders() {
  try {
    const saved = localStorage.getItem('gelwarp_custom_ladders');
    return saved ? JSON.parse(saved) : [];
  } catch (e) {
    return [];
  }
}

function saveCustomLadder(name, weightsArray) {
  const customLadders = loadCustomLadders();
  const id = 'custom_' + Date.now();
  customLadders.push({
    id: id,
    name: name,
    description: "Custom Marker (User defined)",
    weights: weightsArray
  });
  localStorage.setItem('gelwarp_custom_ladders', JSON.stringify(customLadders));
  return id;
}

function deleteCustomLadder(id) {
  let customLadders = loadCustomLadders();
  customLadders = customLadders.filter(l => l.id !== id);
  localStorage.setItem('gelwarp_custom_ladders', JSON.stringify(customLadders));
}

function getAllLadders() {
  return [...MARKER_LADDERS, ...loadCustomLadders()];
}

window.MARKER_LADDERS = MARKER_LADDERS;
window.loadCustomLadders = loadCustomLadders;
window.saveCustomLadder = saveCustomLadder;
window.deleteCustomLadder = deleteCustomLadder;
window.getAllLadders = getAllLadders;
