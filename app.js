// GelWarp SPA - Main Application Logic
// Uses global variables window.MARKER_LADDERS and math functions (getBezierPoint, etc.) from presets.js and math.js.

// --- APPLICATION STATE ---
const state = {
  activeTab: 'visualizer', // 'visualizer', 'profile', 'curve', 'results'
  layers: [], // { id, name, img, opacity, brightness, contrast, invert, file }
  selectedLayerId: null,
  
  grid: {
    numLanes: 10,
    laneWidth: 30, // in pixels
    lanes: [], // { id, p0: {x, y}, p1: {x, y}, p2: {x, y}, bands: [], isMarker: boolean }
    xStart: 0.15,
    xEnd: 0.85,
    yTop: 0.1,
    yBottom: 0.9
  },
  
  selectedLaneIdx: null,
  activeTool: 'pan', // 'pan', 'select', 'add_band', 'delete_band'
  
  viewport: {
    zoom: 1.0,
    panX: 0,
    panY: 0,
    isDragging: false,
    dragStart: { x: 0, y: 0 }
  },
  
  ladders: MARKER_LADDERS,
  selectedLadderId: 'pageruler_prestained',
  customLadderWeights: '',
  
  calibrationModel: {
    type: 'linear', // 'linear', 'spline'
    m: 0,
    b: 0,
    r2: 0,
    splineFn: null,
    calibrated: false
  },
  
  rescueAnchor: {
    active: false,
    mw: 50000,
    laneIdx: null,
    bandIdx: null
  },
  
  interaction: {
    draggedHandle: null,
    hoveredHandle: null,
    draggedFrameCorner: null,
    draggedFrameCenter: null,
    draggedLaneWidth: null,
    draggedProfileBand: null,
    initialBox: null,
    initialLanes: null,
    initialMouse: null
  }
};

// --- DOM ELEMENTS ---
const el = {
  leftPanelTitle: document.getElementById('left-panel-title'),
  canvasCoords: document.getElementById('canvas-coords'),
  
  btnGlobalCenter: document.getElementById('btn-global-center'),
  helpBtn: document.getElementById('help-btn'),
  
  // Capas (Layer manager)
  fileInput: document.getElementById('file-input'),
  dropZone: document.getElementById('drop-zone'),
  browseBtn: document.getElementById('browse-btn'),
  stainsLayerList: document.getElementById('stains-layer-list'),
  layerCount: document.getElementById('layer-count'),
  
  // Adjustments Card
  adjustmentsCard: document.getElementById('adjustments-card'),
  valBrightness: document.getElementById('val-brightness'),
  valContrast: document.getElementById('val-contrast'),
  filterBrightness: document.getElementById('filter-brightness'),
  filterContrast: document.getElementById('filter-contrast'),
  filterInvert: document.getElementById('filter-invert'),
  
  // Rejilla Card
  btnOpenGridModal: document.getElementById('btn-open-grid-modal'),
  btnGridReset: document.getElementById('btn-grid-reset'),
  btnGridAlign: document.getElementById('btn-grid-align'),
  sliderLaneWidth: document.getElementById('slider-lane-width'),
  valLaneWidth: document.getElementById('val-lane-width'),
  gridLanesList: document.getElementById('grid-lanes-list'),
  
  // Calibration & Markers
  ladderSelect: document.getElementById('ladder-select'),
  ladderTableBody: document.getElementById('ladder-table-body'),
  regressionTypeSelect: document.getElementById('regression-type-select'),
  checkRescueAnchor: document.getElementById('check-rescue-anchor'),
  rescueAnchorGroup: document.getElementById('rescue-anchor-group'),
  inputRescueAnchorMw: document.getElementById('input-rescue-anchor-mw'),
  customLadderName: document.getElementById('custom-ladder-name'),
  btnSaveCustomLadder: document.getElementById('btn-save-custom-ladder'),
  
  // Reports
  btnExportCsv: document.getElementById('btn-export-csv'),
  btnGenerateReport: document.getElementById('btn-generate-report'),
  
  // Canvas & Workspace
  viewportContainer: document.getElementById('canvas-viewport'),
  canvas: document.getElementById('editor-canvas'),
  toolSelect: document.getElementById('tool-select'),
  toolPan: document.getElementById('tool-pan'),
  toolAddBand: document.getElementById('tool-add-band'),
  toolDeleteBand: document.getElementById('tool-delete-band'),
  btnZoomFitCenter: document.getElementById('btn-zoom-fit-center'),
  btnZoomIn: document.getElementById('btn-zoom-in'),
  btnZoomOut: document.getElementById('btn-zoom-out'),
  
  // Workspace Views Tab Panels
  densitometryLaneLabel: document.getElementById('densitometry-lane-label'),
  densitometryCanvas: document.getElementById('densitometry-canvas'),
  btnPrevLane: document.getElementById('btn-prev-lane'),
  btnNextLane: document.getElementById('btn-next-lane'),
  laneNavLabel: document.getElementById('lane-nav-label'),
  btnAutoDetect: document.getElementById('btn-auto-detect'),
  sliderDetectSensitivity: document.getElementById('slider-detect-sensitivity'),
  calibrationSvg: document.getElementById('calibration-svg'),
  chartStatModel: document.getElementById('chart-stat-model'),
  chartStatR2: document.getElementById('chart-stat-r2'),
  chartFallbackText: document.getElementById('chart-fallback-text'),
  
  resultsTableBody: document.getElementById('results-table-body'),
  resultsCount: document.getElementById('results-count'),
  
  // Modals
  gridConfigModal: document.getElementById('grid-config-modal'),
  gridConfigModalClose: document.getElementById('grid-config-modal-close'),
  gridConfigModalCancel: document.getElementById('grid-config-modal-cancel'),
  btnRecreateGrid: document.getElementById('btn-recreate-grid'),
  
  helpModal: document.getElementById('help-modal'),
  helpModalClose: document.getElementById('help-modal-close'),
  helpModalOk: document.getElementById('help-modal-ok'),
  
  reportModal: document.getElementById('report-modal'),
  reportModalClose: document.getElementById('report-modal-close'),
  reportBandsTableBody: document.getElementById('report-bands-table-body'),
  reportFitModel: document.getElementById('report-fit-model'),
  reportFitR2: document.getElementById('report-fit-r2'),
  reportFitLanes: document.getElementById('report-fit-lanes'),
  reportDate: document.getElementById('report-date'),
  reportSvgChart: document.getElementById('report-svg-chart'),
  reportBtnPrint: document.getElementById('report-btn-print')
};

const ctx = el.canvas.getContext('2d');
const densCtx = el.densitometryCanvas.getContext('2d');

// --- TOP TABS MAPPING ---
const tabs = [
  { name: 'visualizer', btn: document.getElementById('tab-btn-visualizer'), view: document.getElementById('view-visualizer') },
  { name: 'profile', btn: document.getElementById('tab-btn-profile'), view: document.getElementById('view-profile') },
  { name: 'curve', btn: document.getElementById('tab-btn-curve'), view: document.getElementById('view-curve') },
  { name: 'results', btn: document.getElementById('tab-btn-results-table'), view: document.getElementById('view-results') }
];

// --- HELPER UTILITIES ---
function generateId() {
  return 'lyr_' + Math.random().toString(36).substr(2, 9);
}

function imageToViewport(x, y) {
  return {
    x: x * state.viewport.zoom + state.viewport.panX,
    y: y * state.viewport.zoom + state.viewport.panY
  };
}

function viewportToImage(clientX, clientY) {
  const rect = el.canvas.getBoundingClientRect();
  const scaleX = el.canvas.width / rect.width;
  const scaleY = el.canvas.height / rect.height;
  
  const xCanvas = (clientX - rect.left) * scaleX;
  const yCanvas = (clientY - rect.top) * scaleY;
  
  return {
    x: (xCanvas - state.viewport.panX) / state.viewport.zoom,
    y: (yCanvas - state.viewport.panY) / state.viewport.zoom
  };
}

function distance(p1, p2) {
  return Math.sqrt(Math.pow(p1.x - p2.x, 2) + Math.pow(p1.y - p2.y, 2));
}

function getGridBoundingBox() {
  if (state.grid.lanes.length === 0) return null;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  state.grid.lanes.forEach(l => {
    [l.p0, l.p1, l.p2].forEach(p => {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    });
  });
  return { minX, maxX, minY, maxY };
}

// --- INITIALIZATION ---
function populateLadderSelect() {
  el.ladderSelect.innerHTML = '';
  const allLadders = window.getAllLadders ? window.getAllLadders() : window.MARKER_LADDERS;
  allLadders.forEach((ladder) => {
    const opt = document.createElement('option');
    opt.value = ladder.id;
    opt.textContent = ladder.name;
    el.ladderSelect.appendChild(opt);
  });
  state.ladders = allLadders;
}

function init() {
  populateLadderSelect();
  el.ladderSelect.value = state.selectedLadderId;
  
  // Set default view layout
  setTab('visualizer');
  setTool('pan');
  
  setupEventListeners();
  resizeWorkspaceCanvas();
  render();
  goBackToMainMenu(); // Ensure sidebar displays main dashboard and hides all config cards on first load
  lucide.createIcons();
}

function resizeWorkspaceCanvas() {
  if (state.activeTab === 'visualizer') {
    const containerRect = el.viewportContainer.getBoundingClientRect();
    if (containerRect.width > 0 && containerRect.height > 0) {
      el.canvas.width = containerRect.width;
      el.canvas.height = containerRect.height;
    }
  } else if (state.activeTab === 'profile') {
    const densRect = el.densitometryCanvas.parentNode.getBoundingClientRect();
    if (densRect.width > 0 && densRect.height > 0) {
      el.densitometryCanvas.width = densRect.width;
      el.densitometryCanvas.height = densRect.height;
    }
  }
}

// --- VIEWPORT CENTERING OPTION ---
function centerAndFitImage() {
  let activeLyr = state.layers.find(l => l.id === state.selectedLayerId);
  if (!activeLyr) {
    state.viewport.zoom = 1.0;
    state.viewport.panX = (el.canvas.width - 400) / 2;
    state.viewport.panY = (el.canvas.height - 300) / 2;
    render();
    return;
  }
  
  const img = activeLyr.img;
  const canvasW = el.canvas.width;
  const canvasH = el.canvas.height;
  
  const zoomW = (canvasW * 0.85) / img.width;
  const zoomH = (canvasH * 0.85) / img.height;
  
  state.viewport.zoom = Math.min(zoomW, zoomH, 2.5); // Cap max initial zoom factor
  state.viewport.panX = (canvasW - img.width * state.viewport.zoom) / 2;
  state.viewport.panY = (canvasH - img.height * state.viewport.zoom) / 2;
  
  render();
}

function zoomToFitImage(img) {
  const canvasW = el.canvas.width;
  const canvasH = el.canvas.height;
  state.viewport.zoom = Math.min((canvasW * 0.85) / img.width, (canvasH * 0.85) / img.height, 2.5);
  state.viewport.panX = (canvasW - img.width * state.viewport.zoom) / 2;
  state.viewport.panY = (canvasH - img.height * state.viewport.zoom) / 2;
}

// --- TOP TABS NAVIGATOR ---
function setTab(tabName) {
  state.activeTab = tabName;
  
  tabs.forEach(t => {
    if (t.name === tabName) {
      t.btn.classList.add('active');
      t.view.classList.add('active');
    } else {
      t.btn.classList.remove('active');
      t.view.classList.remove('active');
    }
  });
  
  setTimeout(() => {
    if (state.activeTab === 'visualizer') {
      resizeWorkspaceCanvas();
      render();
    } else if (state.activeTab === 'profile') {
      resizeWorkspaceCanvas();
      drawDensitometryProfile();
    } else if (state.activeTab === 'curve') {
      updateCalibrationChartUI();
    } else if (state.activeTab === 'results') {
      updateResultsTable();
    }
    
    lucide.createIcons();
  }, 50);
}

// --- ACTIVE WORKSPACE TOOLS CONTROLLER ---
function updateCanvasCursor() {
  if (state.activeTool === 'pan') {
    el.canvas.style.cursor = state.viewport.isDragging ? 'grabbing' : 'grab';
  } else if (state.activeTool === 'select') {
    el.canvas.style.cursor = 'default';
  } else if (state.activeTool === 'add_band') {
    el.canvas.style.cursor = 'copy';
  } else if (state.activeTool === 'delete_band') {
    el.canvas.style.cursor = 'no-drop';
  } else if (state.activeTool === 'draw_grid') {
    el.canvas.style.cursor = 'crosshair';
  }
}

function setTool(toolName) {
  state.activeTool = toolName;
  
  const tools = [
    { name: 'select', btn: el.toolSelect },
    { name: 'pan', btn: el.toolPan },
    { name: 'add_band', btn: el.toolAddBand },
    { name: 'delete_band', btn: el.toolDeleteBand }
  ];
  
  tools.forEach(t => {
    if (t.btn) {
      if (t.name === toolName) t.btn.classList.add('active');
      else t.btn.classList.remove('active');
    }
  });
  
  updateCanvasCursor();
  render();
}

// --- PREPARATION & TIFF DECODER (UTIF.js) ---
function addImageLayer(file) {
  const isTiff = file.name.toLowerCase().endsWith('.tif') || file.name.toLowerCase().endsWith('.tiff') || file.type === 'image/tiff';
  
  if (isTiff) {
    // ArrayBuffer reader for UTIF decoding
    const reader = new FileReader();
    reader.onload = function(e) {
      try {
        const buffer = e.target.result;
        const ifds = UTIF.decode(buffer);
        UTIF.decodeImage(buffer, ifds[0]);
        const rgba = UTIF.toRGBA8(ifds[0]);
        
        const width = ifds[0].width;
        const height = ifds[0].height;
        
        const offscreen = document.createElement('canvas');
        offscreen.width = width;
        offscreen.height = height;
        const oCtx = offscreen.getContext('2d');
        const imgData = oCtx.createImageData(width, height);
        imgData.data.set(new Uint8ClampedArray(rgba.buffer));
        oCtx.putImageData(imgData, 0, 0);
        
        const img = new Image();
        img.onload = function() {
          const id = generateId();
          state.layers.push({
            id: id,
            name: file.name,
            img: img,
            opacity: 1.0,
            brightness: 0,
            contrast: 0,
            invert: false,
            file: file
          });
          
          state.selectedLayerId = id;
          updateLayerListUI();
          enableAdjustmentsCard();
          
          // Auto center immediately
          centerAndFitImage();
        };
        img.src = offscreen.toDataURL();
      } catch (err) {
        console.error("TIFF Decoding error:", err);
        alert(`Error al decodificar la imagen TIFF localmente: ${err.message}. Verifica que no sea un archivo corrupto.`);
      }
    };
    reader.readAsArrayBuffer(file);
  } else {
    // Native formats (PNG, JPG, WebP)
    const reader = new FileReader();
    reader.onload = function(event) {
      const img = new Image();
      img.onload = function() {
        const id = generateId();
        state.layers.push({
          id: id,
          name: file.name,
          img: img,
          opacity: 1.0,
          brightness: 0,
          contrast: 0,
          invert: false,
          file: file
        });
        
        state.selectedLayerId = id;
        updateLayerListUI();
        enableAdjustmentsCard();
        
        // Auto center immediately
        centerAndFitImage();
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  }
}

function updateLayerListUI() {
  el.layerCount.textContent = `${state.layers.length} Capas`;
  
  if (state.layers.length === 0) {
    el.stainsLayerList.innerHTML = `
      <p style="text-align: center; color: var(--text-muted); font-size: 0.72rem; padding: 0.5rem 0;">
        No hay imágenes cargadas.
      </p>
    `;
    disableAdjustmentsCard();
    return;
  }
  
  el.stainsLayerList.innerHTML = state.layers.map((lyr) => {
    const isSelected = lyr.id === state.selectedLayerId;
    const eyeIcon = lyr.opacity > 0 ? 'eye' : 'eye-off';
    
    return `
      <div class="layer-item ${isSelected ? 'active' : ''}" data-layer-id="${lyr.id}">
        <div class="layer-row">
          <div class="layer-info" style="cursor: pointer;">
            <i data-lucide="image"></i>
            <span class="layer-name" title="${lyr.name}">${lyr.name}</span>
          </div>
          <div class="layer-actions">
            <button class="btn btn-icon-only btn-secondary toggle-visibility" data-layer-id="${lyr.id}" title="Ocultar/Mostrar">
              <i data-lucide="${eyeIcon}" style="width: 14px; height: 14px;"></i>
            </button>
            <button class="btn btn-icon-only btn-secondary delete-layer" data-layer-id="${lyr.id}" title="Eliminar Capa">
              <i data-lucide="trash-2" style="width: 14px; height: 14px;"></i>
            </button>
          </div>
        </div>
        <div class="layer-opacity-row">
          <i data-lucide="sun-medium" style="width: 12px; height: 12px; color: var(--text-muted);"></i>
          <input type="range" class="slider-input layer-opacity-slider" data-layer-id="${lyr.id}" min="0" max="100" value="${Math.round(lyr.opacity * 100)}">
          <span>${Math.round(lyr.opacity * 100)}%</span>
        </div>
      </div>
    `;
  }).join('');
  
  lucide.createIcons();
  
  // Layer list bindings
  el.stainsLayerList.querySelectorAll('.layer-info').forEach(info => {
    info.addEventListener('click', (e) => {
      const item = e.target.closest('.layer-item');
      state.selectedLayerId = item.dataset.layerId;
      updateLayerListUI();
      enableAdjustmentsCard();
      render();
    });
  });
  
  el.stainsLayerList.querySelectorAll('.toggle-visibility').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.dataset.layerId;
      const lyr = state.layers.find(l => l.id === id);
      if (lyr) {
        lyr.opacity = lyr.opacity === 0 ? 1.0 : 0.0;
        updateLayerListUI();
        render();
      }
    });
  });

  el.stainsLayerList.querySelectorAll('.delete-layer').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.dataset.layerId;
      state.layers = state.layers.filter(l => l.id !== id);
      if (state.selectedLayerId === id) {
        state.selectedLayerId = state.layers.length > 0 ? state.layers[0].id : null;
      }
      updateLayerListUI();
      enableAdjustmentsCard();
      render();
    });
  });

  el.stainsLayerList.querySelectorAll('.layer-opacity-slider').forEach(slider => {
    slider.addEventListener('input', (e) => {
      const id = slider.dataset.layerId;
      const lyr = state.layers.find(l => l.id === id);
      if (lyr) {
        lyr.opacity = parseInt(e.target.value) / 100;
        slider.nextElementSibling.textContent = `${e.target.value}%`;
        render();
      }
    });
  });
}

function enableAdjustmentsCard() {
  const activeLyr = state.layers.find(l => l.id === state.selectedLayerId);
  if (!activeLyr) {
    disableAdjustmentsCard();
    return;
  }
  el.adjustmentsCard.style.opacity = '1';
  el.adjustmentsCard.style.pointerEvents = 'all';
  el.filterBrightness.value = activeLyr.brightness;
  el.valBrightness.textContent = `${activeLyr.brightness}%`;
  el.filterContrast.value = activeLyr.contrast;
  el.valContrast.textContent = `${activeLyr.contrast}%`;
  el.filterInvert.checked = activeLyr.invert;

  const filtersBtn = document.getElementById('menu-btn-filters');
  if (filtersBtn) {
    filtersBtn.removeAttribute('disabled');
  }
}

function disableAdjustmentsCard() {
  el.adjustmentsCard.style.opacity = '0.5';
  el.adjustmentsCard.style.pointerEvents = 'none';
  el.valBrightness.textContent = '0%';
  el.valContrast.textContent = '0%';
  el.filterBrightness.value = 0;
  el.filterContrast.value = 0;
  el.filterInvert.checked = false;

  const filtersBtn = document.getElementById('menu-btn-filters');
  if (filtersBtn) {
    filtersBtn.setAttribute('disabled', 'true');
  }
}

// --- SIDEBAR DASHBOARD NAVIGATION CONTROLLER ---
function showSidebarCard(cardId) {
  const mainMenu = document.getElementById('sidebar-main-menu');
  if (mainMenu) mainMenu.style.display = 'none';

  document.querySelectorAll('.collapsible-card').forEach(c => {
    c.classList.remove('active-card');
  });

  const card = document.getElementById(cardId);
  if (card) {
    card.classList.add('active-card');
  }

  // Update left panel title dynamically to show back button context
  if (el.leftPanelTitle) {
    const titles = {
      'card-layers': 'Capas de Gel',
      'adjustments-card': 'Filtros Visuales',
      'card-grid': 'Trazado de Rejilla',
      'card-calibration': 'Marcador y Regresión',
      'card-reports': 'Datos y Reportes'
    };
    el.leftPanelTitle.innerHTML = `<i data-lucide="sliders"></i> ${titles[cardId] || 'Herramientas'}`;
    lucide.createIcons();
  }
}

function goBackToMainMenu() {
  document.querySelectorAll('.collapsible-card').forEach(c => {
    c.classList.remove('active-card');
  });

  const mainMenu = document.getElementById('sidebar-main-menu');
  if (mainMenu) mainMenu.style.display = 'flex';

  if (el.leftPanelTitle) {
    el.leftPanelTitle.innerHTML = `<i data-lucide="sliders"></i> Herramientas de Gel`;
    lucide.createIcons();
  }
}

// --- DEFORMABLE GRID GENERATION ---
function recreateGridDefault() {
  // Triggers when grid is reset
  const lanesCount = state.grid.numLanes;
  let width = el.canvas.width;
  let height = el.canvas.height;
  
  const activeLyr = state.layers.find(l => l.id === state.selectedLayerId);
  if (activeLyr) {
    width = activeLyr.img.width;
    height = activeLyr.img.height;
  }
  
  const xStart = width * state.grid.xStart;
  const xEnd = width * state.grid.xEnd;
  const yTop = height * state.grid.yTop;
  const yBottom = height * state.grid.yBottom;
  
  const lanes = [];
  for (let i = 0; i < lanesCount; i++) {
    const fraction = lanesCount > 1 ? i / (lanesCount - 1) : 0.5;
    const x = xStart + (xEnd - xStart) * fraction;
    
    lanes.push({
      id: i,
      p0: { x: x, y: yTop },
      p1: { x: x, y: (yTop + yBottom) / 2 },
      p2: { x: x, y: yBottom },
      bands: [],
      isMarker: (i === 0),
      width: state.grid.laneWidth
    });
  }
  
  state.grid.lanes = lanes;
  state.selectedLaneIdx = 0;
  updateGridLanesListUI();
  updateLaneDiagnosticUI();
  calculateCalibration();
  render();
}

function generateGridFromModal() {
  const lanesCountInput = document.getElementById('grid-lanes-count');
  const mpmSelect = document.getElementById('modal-grid-mpm-select');
  const laneWidthInput = document.getElementById('modal-grid-lane-width-input');
  const autoDetectCheck = document.getElementById('modal-auto-detect');
  const sensitivityInput = document.getElementById('modal-detect-sensitivity');
  
  const lanesCount = parseInt(lanesCountInput.value) || 10;
  const mpmConfig = mpmSelect.value;
  const laneWidth = parseInt(laneWidthInput.value) || 200;
  
  state.pendingGridConfig = {
    numLanes: lanesCount,
    mpmPattern: mpmConfig,
    laneWidth: laneWidth,
    autoDetect: autoDetectCheck ? autoDetectCheck.checked : false,
    autoDetectSensitivity: sensitivityInput ? parseInt(sensitivityInput.value) : 50
  };
  
  // Sync sidebar controls
  el.sliderLaneWidth.value = laneWidth;
  el.valLaneWidth.textContent = `${laneWidth}px`;
  
  // Close the modal
  el.gridConfigModal.style.display = 'none';
  
  setTool('draw_grid');
}

function updateGridLanesListUI() {
  if (state.grid.lanes.length === 0) {
    el.gridLanesList.innerHTML = `<p style="color: var(--text-muted); font-size: 0.7rem; text-align: center; padding: 0.5rem 0;">No hay rejilla generada.</p>`;
    return;
  }
  
  el.gridLanesList.innerHTML = state.grid.lanes.map((lane) => {
    const isSelected = lane.id === state.selectedLaneIdx;
    const color = isSelected ? 'var(--accent-cyan)' : 'var(--text-muted)';
    const textPrefix = lane.isMarker ? ' (MPM)' : '';
    const laneWidthVal = lane.width !== undefined ? lane.width : state.grid.laneWidth;
    
    return `
      <div class="lane-item ${isSelected ? 'selected' : ''}" data-lane-idx="${lane.id}" style="display: flex; flex-direction: column; gap: 0.25rem; align-items: stretch; height: auto; padding: 0.5rem 0.6rem;">
        <div style="display: flex; justify-content: space-between; align-items: center; width: 100%;">
          <span class="lane-label" style="display: flex; align-items: center; gap: 0.2rem;">
            <span class="lane-label-color" style="background-color: ${color}"></span>
            <input type="text" class="lane-name-input" data-lane-idx="${lane.id}" value="${lane.name || 'Carril ' + (lane.id + 1)}" style="background: transparent; border: 1px solid transparent; color: var(--text-main); font-family: inherit; font-size: inherit; font-weight: inherit; padding: 2px; width: 100px; outline: none;" onclick="event.stopPropagation();" onfocus="this.style.border='1px solid var(--border-light)'; this.style.background='var(--bg-elevated)';" onblur="this.style.border='1px solid transparent'; this.style.background='transparent';">
            <span style="font-size: 0.7em;">${textPrefix}</span>
          </span>
          <div style="display: flex; align-items: center; gap: 0.45rem;">
            <div class="lane-item-mpm-checkbox" style="display: flex; align-items: center; gap: 0.15rem;" onclick="event.stopPropagation();">
              <input type="checkbox" class="lane-mpm-chk" id="lane-mpm-${lane.id}" data-lane-idx="${lane.id}" ${lane.isMarker ? 'checked' : ''}>
              <label for="lane-mpm-${lane.id}">MPM</label>
            </div>
            <span class="lane-band-count">${lane.bands.length} Bandas</span>
          </div>
        </div>
        
        <!-- Individual Lane Width Slider -->
        <div class="lane-width-adjuster" onclick="event.stopPropagation();" style="display: flex; align-items: center; gap: 0.3rem; width: 100%; margin-top: 0.15rem;">
          <span style="font-size: 0.65rem; color: var(--text-secondary); white-space: nowrap;">Ancho:</span>
          <input type="range" class="lane-width-slider" data-lane-idx="${lane.id}" min="5" max="300" value="${laneWidthVal}" style="flex: 1; height: 4px; cursor: pointer; accent-color: var(--accent-cyan);">
          <span style="font-size: 0.65rem; color: var(--text-secondary); width: 32px; text-align: right; font-weight: 500;">${laneWidthVal}px</span>
        </div>
      </div>
    `;
  }).join('');
  
  // Grid lane item selections
  el.gridLanesList.querySelectorAll('.lane-item').forEach(item => {
    item.addEventListener('click', () => {
      state.selectedLaneIdx = parseInt(item.dataset.laneIdx);
      updateGridLanesListUI();
      updateLaneDiagnosticUI();
      render();
    });
  });

  // Marker toggle checkboxes inside lane items
  el.gridLanesList.querySelectorAll('.lane-mpm-chk').forEach(chk => {
    chk.addEventListener('change', (e) => {
      const idx = parseInt(chk.dataset.laneIdx);
      const isChecked = chk.checked;
      state.grid.lanes[idx].isMarker = isChecked;
      
      // Update its bands molecular standard identity
      state.grid.lanes[idx].bands.forEach((band) => {
        band.isMarkerBand = isChecked;
      });
      
      calculateCalibration();
      updateGridLanesListUI();
      render();
    });
  });

  // Individual lane width slider adjustments
  el.gridLanesList.querySelectorAll('.lane-width-slider').forEach(slider => {
    slider.addEventListener('input', (e) => {
      const idx = parseInt(slider.dataset.laneIdx);
      const widthVal = parseInt(slider.value);
      state.grid.lanes[idx].width = widthVal;
      slider.nextElementSibling.textContent = `${widthVal}px`;
      
      // If this is the currently selected lane, sync the global slider too
      if (idx === state.selectedLaneIdx) {
        el.sliderLaneWidth.value = widthVal;
        el.valLaneWidth.textContent = `${widthVal}px`;
      }
      
      render();
      drawDensitometryProfile();
    });
  });

  el.gridLanesList.querySelectorAll('.lane-name-input').forEach(input => {
    input.addEventListener('change', (e) => {
      const idx = parseInt(input.dataset.laneIdx);
      state.grid.lanes[idx].name = input.value;
      input.style.border = '1px solid transparent';
      input.style.background = 'transparent';
      updateLaneDiagnosticUI();
      render();
    });
  });
}

function updateLaneDiagnosticUI() {
  if (state.selectedLaneIdx === null || state.grid.lanes.length === 0) {
    el.densitometryLaneLabel.textContent = 'Carril Seleccionado: Ninguno';
    return;
  }
  const lane = state.grid.lanes[state.selectedLaneIdx];
  const isMarker = lane.isMarker;
  const textPrefix = isMarker ? ' (MARCADOR MPM)' : ' (MUESTRA)';
  el.densitometryLaneLabel.textContent = `Perfil Densitométrico: ${lane.name || 'Carril ' + (state.selectedLaneIdx + 1)}${textPrefix}`;
  
  // Sync the global slider with the selected lane's individual width
  const laneWidthVal = lane.width !== undefined ? lane.width : state.grid.laneWidth;
  el.sliderLaneWidth.value = laneWidthVal;
  el.valLaneWidth.textContent = `${laneWidthVal}px`;
  
  drawDensitometryProfile();
}

function autoAlignLanes() {
  if (state.grid.lanes.length === 0) return;
  const activeLyr = state.layers.find(l => l.id === state.selectedLayerId && l.opacity > 0);
  if (!activeLyr) return;
  
  const offscreen = document.createElement('canvas');
  offscreen.width = activeLyr.img.width;
  offscreen.height = activeLyr.img.height;
  const oCtx = offscreen.getContext('2d');
  oCtx.drawImage(activeLyr.img, 0, 0);
  const imgData = oCtx.getImageData(0, 0, offscreen.width, offscreen.height);
  
  function getPixelAverage(x, y) {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || x >= imgData.width || y < 0 || y >= imgData.height) return 255;
    const idx = (y * imgData.width + x) * 4;
    return (imgData.data[idx] + imgData.data[idx+1] + imgData.data[idx+2]) / 3;
  }
  
  state.grid.lanes.forEach((lane) => {
    const scanWidth = 25;
    const step = 1;
    
    function findBestLocalX(px, py) {
      let minVal = Infinity;
      let bestX = px;
      for (let dx = -scanWidth; dx <= scanWidth; dx += step) {
        const xScan = px + dx;
        let total = 0;
        let samples = 0;
        for (let dy = -15; dy <= 15; dy++) {
          total += getPixelAverage(xScan, py + dy);
          samples++;
        }
        const avg = total / samples;
        if (avg < minVal) {
          minVal = avg;
          bestX = xScan;
        }
      }
      return bestX;
    }
    
    lane.p0.x = findBestLocalX(lane.p0.x, lane.p0.y);
    lane.p1.x = findBestLocalX(lane.p1.x, lane.p1.y);
    lane.p2.x = findBestLocalX(lane.p2.x, lane.p2.y);
  });
  
  calculateCalibration();
  render();
  updateLaneDiagnosticUI();
}

// --- DENSITOMETRIC SIGNAL EXTRACTION (Optical Density) ---
el.densitometryCanvas.addEventListener('mousedown', (e) => {
  if (state.activeTab !== 'profile' || state.selectedLaneIdx === null) return;
  const rect = el.densitometryCanvas.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const lane = state.grid.lanes[state.selectedLaneIdx];
  const w = el.densitometryCanvas.width;
  
  let clickedBandIdx = null;
  lane.bands.forEach((band, bIdx) => {
    const bandX = band.t * (w - 20) + 10;
    if (Math.abs(x - bandX) < 8) clickedBandIdx = bIdx;
  });
  
  if (clickedBandIdx !== null) state.interaction.draggedProfileBand = clickedBandIdx;
});

el.densitometryCanvas.addEventListener('mousemove', (e) => {
  if (state.activeTab !== 'profile' || state.selectedLaneIdx === null) return;
  const rect = el.densitometryCanvas.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const w = el.densitometryCanvas.width;
  
  const lane = state.grid.lanes[state.selectedLaneIdx];
  let hover = false;
  lane.bands.forEach(band => {
    const bandX = band.t * (w - 20) + 10;
    if (Math.abs(x - bandX) < 8) hover = true;
  });
  el.densitometryCanvas.style.cursor = hover ? 'ew-resize' : 'default';
  
  if (state.interaction.draggedProfileBand !== null) {
    const tNew = Math.max(0, Math.min(1, (x - 10) / (w - 20)));
    const band = lane.bands[state.interaction.draggedProfileBand];
    band.t = tNew;
    const totalLen = getBezierLength(lane.p0, lane.p1, lane.p2, 1.0);
    const bandLen = getBezierLength(lane.p0, lane.p1, lane.p2, tNew);
    band.rf = totalLen > 0 ? bandLen / totalLen : tNew;
    
    calculateCalibration();
    drawDensitometryProfile();
    render();
  }
});

const endProfileDrag = () => {
  if (state.interaction.draggedProfileBand !== null) {
    const lane = state.grid.lanes[state.selectedLaneIdx];
    lane.bands.sort((a, b) => a.rf - b.rf);
    state.interaction.draggedProfileBand = null;
    calculateCalibration();
    drawDensitometryProfile();
    updateGridLanesListUI();
    render();
  }
};
el.densitometryCanvas.addEventListener('mouseup', endProfileDrag);
el.densitometryCanvas.addEventListener('mouseleave', endProfileDrag);

function autoDetectBands(laneIdx, sensitivity) {
  const lane = state.grid.lanes[laneIdx];
  if (!lane) return;
  const steps = 150;
  const intensityData = [];
  const activeLyr = state.layers.find(l => l.id === state.selectedLayerId && l.opacity > 0);
  if (!activeLyr) return;

  const offscreen = document.createElement('canvas');
  offscreen.width = activeLyr.img.width;
  offscreen.height = activeLyr.img.height;
  const oCtx = offscreen.getContext('2d');
  oCtx.filter = `brightness(${activeLyr.brightness + 100}%) contrast(${activeLyr.contrast + 100}%) invert(${activeLyr.invert ? 1 : 0})`;
  oCtx.drawImage(activeLyr.img, 0, 0);
  const imgData = oCtx.getImageData(0, 0, offscreen.width, offscreen.height);

  function getPixelAverage(x, y) {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || x >= imgData.width || y < 0 || y >= imgData.height) return 0;
    const idx = (y * imgData.width + x) * 4;
    return (imgData.data[idx] + imgData.data[idx+1] + imgData.data[idx+2]) / 3;
  }

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const pt = getBezierPoint(lane.p0, lane.p1, lane.p2, t);
    let totalIntensity = 0;
    let sampleCount = 0;
    const halfW = (lane.width !== undefined ? lane.width : state.grid.laneWidth) / 2;
    for (let offset = -halfW; offset <= halfW; offset += 2) {
      const rawInt = getPixelAverage(pt.x + offset, pt.y);
      totalIntensity += (255 - rawInt);
      sampleCount++;
    }
    intensityData.push(totalIntensity / sampleCount);
  }

  const smoothed = [];
  for (let i = 0; i < intensityData.length; i++) {
    let sum = 0; let count = 0;
    for (let j = Math.max(0, i-2); j <= Math.min(intensityData.length-1, i+2); j++) {
      sum += intensityData[j]; count++;
    }
    smoothed.push(sum/count);
  }

  let minVal = Math.min(...smoothed);
  let maxVal = Math.max(...smoothed);
  const range = maxVal - minVal;
  const thresh = minVal + range * (1 - (sensitivity / 100));
  
  const peaks = [];
  for (let i = 2; i < smoothed.length - 2; i++) {
    if (smoothed[i] > thresh && 
        smoothed[i] > smoothed[i-1] && 
        smoothed[i] > smoothed[i+1] &&
        smoothed[i] > smoothed[i-2] &&
        smoothed[i] > smoothed[i+2]) {
      
      const t = i / steps;
      const totalLen = getBezierLength(lane.p0, lane.p1, lane.p2, 1.0);
      const bandLen = getBezierLength(lane.p0, lane.p1, lane.p2, t);
      const rf = totalLen > 0 ? bandLen / totalLen : t;
      peaks.push({ t, rf, mw: null, isMarkerBand: lane.isMarker, assignedWeight: null });
    }
  }

  lane.bands = peaks;
}

function drawDensitometryProfile() {
  if (state.selectedLaneIdx === null || state.grid.lanes.length === 0 || state.activeTab !== 'profile') return;
  const lane = state.grid.lanes[state.selectedLaneIdx];

  // Sync navigator label
  const laneName = lane.name || `Carril ${state.selectedLaneIdx + 1}`;
  const markerTag = lane.isMarker ? ' (MPM)' : '';
  if (el.laneNavLabel) el.laneNavLabel.textContent = laneName + markerTag;
  if (el.densitometryLaneLabel) el.densitometryLaneLabel.innerHTML = `<i data-lucide="activity"></i> ${laneName}${markerTag}`;
  lucide.createIcons();
  
  const steps = 150;
  const intensityData = [];
  
  const activeLyr = state.layers.find(l => l.id === state.selectedLayerId && l.opacity > 0);
  if (!activeLyr) {
    densCtx.clearRect(0, 0, el.densitometryCanvas.width, el.densitometryCanvas.height);
    return;
  }
  
  const offscreen = document.createElement('canvas');
  offscreen.width = activeLyr.img.width;
  offscreen.height = activeLyr.img.height;
  const oCtx = offscreen.getContext('2d');
  
  oCtx.filter = `brightness(${activeLyr.brightness + 100}%) contrast(${activeLyr.contrast + 100}%) invert(${activeLyr.invert ? 1 : 0})`;
  oCtx.drawImage(activeLyr.img, 0, 0);
  const imgData = oCtx.getImageData(0, 0, offscreen.width, offscreen.height);
  
  function getPixelAverage(x, y) {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || x >= imgData.width || y < 0 || y >= imgData.height) return 0;
    const idx = (y * imgData.width + x) * 4;
    return (imgData.data[idx] + imgData.data[idx+1] + imgData.data[idx+2]) / 3;
  }
  
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const pt = getBezierPoint(lane.p0, lane.p1, lane.p2, t);
    
    let totalIntensity = 0;
    let sampleCount = 0;
    const halfW = (lane.width !== undefined ? lane.width : state.grid.laneWidth) / 2;
    for (let offset = -halfW; offset <= halfW; offset += 2) {
      const rawInt = getPixelAverage(pt.x + offset, pt.y);
      const invertedInt = 255 - rawInt; // Invert absorption
      totalIntensity += invertedInt;
      sampleCount++;
    }
    intensityData.push(totalIntensity / sampleCount);
  }
  
  const w = el.densitometryCanvas.width;
  const h = el.densitometryCanvas.height;
  densCtx.clearRect(0, 0, w, h);
  
  // Render gridlines
  densCtx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
  densCtx.lineWidth = 1;
  for (let x = 0; x < w; x += 40) {
    densCtx.beginPath();
    densCtx.moveTo(x, 0);
    densCtx.lineTo(x, h);
    densCtx.stroke();
  }
  for (let y = 0; y < h; y += 30) {
    densCtx.beginPath();
    densCtx.moveTo(0, y);
    densCtx.lineTo(w, y);
    densCtx.stroke();
  }
  
  let minVal = Math.min(...intensityData);
  let maxVal = Math.max(...intensityData);
  const diff = maxVal - minVal || 1.0;
  
  // Fill area under curve for extra visual impact
  densCtx.beginPath();
  intensityData.forEach((val, idx) => {
    const x = (idx / steps) * (w - 20) + 10;
    const y = h - 22 - ((val - minVal) / diff) * (h - 38);
    if (idx === 0) densCtx.moveTo(x, y);
    else densCtx.lineTo(x, y);
  });
  densCtx.lineTo((steps / steps) * (w - 20) + 10, h - 22);
  densCtx.lineTo(10, h - 22);
  densCtx.closePath();
  const fillGrad = densCtx.createLinearGradient(0, 0, 0, h);
  fillGrad.addColorStop(0, 'rgba(0, 242, 254, 0.25)');
  fillGrad.addColorStop(1, 'rgba(0, 242, 254, 0.0)');
  densCtx.fillStyle = fillGrad;
  densCtx.fill();

  // Draw the main curve line — vivid and bright
  densCtx.beginPath();
  intensityData.forEach((val, idx) => {
    const x = (idx / steps) * (w - 20) + 10;
    const y = h - 22 - ((val - minVal) / diff) * (h - 38);
    if (idx === 0) densCtx.moveTo(x, y);
    else densCtx.lineTo(x, y);
  });
  densCtx.shadowBlur = 12;
  densCtx.shadowColor = '#00f2fe';
  densCtx.strokeStyle = '#00f2fe';   // MUST use hex, not CSS var — canvas ignores CSS variables
  densCtx.lineWidth = 3;
  densCtx.stroke();
  densCtx.shadowBlur = 0;
  
  // Overlay placed bands
  lane.bands.forEach((band) => {
    const x = band.t * (w - 20) + 10;
    densCtx.strokeStyle = band.isMarkerBand ? '#00f5d4' : '#ff3366';
    densCtx.lineWidth = 1.5;
    densCtx.beginPath();
    densCtx.moveTo(x, 5);
    densCtx.lineTo(x, h - 20);
    densCtx.stroke();
    
    densCtx.fillStyle = 'rgba(255,255,255,0.75)';
    densCtx.font = '8px Inter';
    densCtx.fillText(band.isMarkerBand ? 'MK' : (band.mw ? band.mw.toFixed(1) + 'k' : 'BD'), x + 3, 14);
  });
  
  densCtx.fillStyle = '#64748b';
  densCtx.font = '9px Inter';
  densCtx.fillText('Pozo (T=0)', 6, h - 6);
  densCtx.fillText('Frente (T=1)', w - 62, h - 6);
}

// --- DOUBLE MARKER CALIBRATION & RESULTS MATH ---
function calculateCalibration() {
  const ladder = state.ladders.find(l => l.id === state.selectedLadderId);
  if (!ladder || state.grid.lanes.length === 0) return;
  
  let calibrationPoints = [];
  
  state.grid.lanes.forEach((lane) => {
    if (lane.isMarker) {
      // Sort the bands in this marker lane by Rf, then map ladder standards
      const markerBands = [...lane.bands].sort((a, b) => a.rf - b.rf);
      markerBands.forEach((band, idx) => {
        band.isMarkerBand = true;
        if (idx < ladder.weights.length) {
          band.assignedWeight = ladder.weights[idx];
          band.mw = ladder.weights[idx];
          calibrationPoints.push({
            x: band.rf,
            y: Math.log10(band.assignedWeight)
          });
        } else {
          band.assignedWeight = null;
          band.mw = null;
        }
      });
    } else {
      // For sample lanes, guarantee bands are not marked as standards
      lane.bands.forEach((band) => {
        band.isMarkerBand = false;
        band.assignedWeight = null;
      });
    }
  });
  
  if (state.rescueAnchor.active) {
    const rIdx = state.rescueAnchor.laneIdx;
    const bIdx = state.rescueAnchor.bandIdx;
    if (rIdx !== null && bIdx !== null && state.grid.lanes[rIdx]) {
      const anchorBand = state.grid.lanes[rIdx].bands[bIdx];
      if (anchorBand) {
        calibrationPoints.push({
          x: anchorBand.rf,
          y: Math.log10(state.rescueAnchor.mw)
        });
        anchorBand.mw = state.rescueAnchor.mw;
      }
    }
  }
  
  if (calibrationPoints.length < 2) {
    state.calibrationModel.calibrated = false;
    updateCalibrationChartUI();
    updateResultsTable();
    updateLadderTable();
    return;
  }
  
  const fitType = el.regressionTypeSelect.value;
  state.calibrationModel.type = fitType;
  
  if (fitType === 'linear') {
    const { m, b, r2 } = linearRegression(calibrationPoints);
    state.calibrationModel.m = m;
    state.calibrationModel.b = b;
    state.calibrationModel.r2 = r2;
    state.calibrationModel.calibrated = true;
    
    state.grid.lanes.forEach((lane) => {
      if (!lane.isMarker) {
        lane.bands.forEach((band) => {
          const logMW = m * band.rf + b;
          band.mw = Math.pow(10, logMW);
        });
      }
    });
  } else if (fitType === 'spline') {
    calibrationPoints.sort((a, b) => a.x - b.x);
    
    const uniquePoints = [];
    calibrationPoints.forEach((pt) => {
      if (uniquePoints.length === 0 || Math.abs(uniquePoints[uniquePoints.length - 1].x - pt.x) > 1e-5) {
        uniquePoints.push(pt);
      }
    });
    
    if (uniquePoints.length < 2) {
      state.calibrationModel.calibrated = false;
      updateCalibrationChartUI();
      updateResultsTable();
      updateLadderTable();
      return;
    }
    
    try {
      const splineFn = createCubicSpline(uniquePoints);
      state.calibrationModel.splineFn = splineFn;
      state.calibrationModel.calibrated = true;
      
      let ssTot = 0;
      let ssRes = 0;
      let sumY = uniquePoints.reduce((acc, p) => acc + p.y, 0);
      const meanY = sumY / uniquePoints.length;
      
      uniquePoints.forEach((pt) => {
        const predY = splineFn(pt.x);
        ssTot += Math.pow(pt.y - meanY, 2);
        ssRes += Math.pow(pt.y - predY, 2);
      });
      state.calibrationModel.r2 = ssTot === 0 ? 1 : 1 - ssRes / ssTot;
      
      state.grid.lanes.forEach((lane) => {
        if (!lane.isMarker) {
          lane.bands.forEach((band) => {
            const logMW = splineFn(band.rf);
            band.mw = Math.pow(10, logMW);
          });
        }
      });
    } catch (e) {
      console.error("Spline fitting failed:", e);
      state.calibrationModel.calibrated = false;
    }
  }
  
  updateCalibrationChartUI();
  updateLadderTable();
  updateResultsTable();
}

function updateCalibrationChartUI() {
  const svg = el.calibrationSvg;
  if (state.activeTab !== 'curve') return;
  
  if (!state.calibrationModel.calibrated) {
    svg.innerHTML = `
      <text x="150" y="100" fill="var(--text-muted)" font-size="9" text-anchor="middle" id="chart-fallback-text">
        Faltan bandas de patrón marcadas (Mín. 2 en los carriles patrones)
      </text>
    `;
    el.chartStatModel.textContent = 'Modelo: --';
    el.chartStatR2.textContent = 'R²: --';
    return;
  }
  
  el.chartStatModel.textContent = `Modelo: ${state.calibrationModel.type === 'linear' ? 'Regresión Log-Lineal' : 'Splines Cúbicos'}`;
  el.chartStatR2.textContent = `R²: ${state.calibrationModel.r2.toFixed(4)}`;
  
  // Gather standard marker points from all marker lanes
  const points = [];
  state.grid.lanes.forEach((lane) => {
    if (lane.isMarker) {
      lane.bands.forEach((band) => {
        if (band.isMarkerBand && band.assignedWeight !== null) {
          points.push({
            rf: band.rf,
            logMW: Math.log10(band.assignedWeight),
            mw: band.assignedWeight,
            laneId: lane.id + 1
          });
        }
      });
    }
  });
  
  if (points.length === 0) return;
  
  const samplePoints = [];
  state.grid.lanes.forEach((lane) => {
    if (!lane.isMarker) {
      lane.bands.forEach((band) => {
        if (band.mw) {
          samplePoints.push({
            rf: band.rf,
            logMW: Math.log10(band.mw),
            mw: band.mw,
            laneId: lane.id + 1
          });
        }
      });
    }
  });
  
  const xMin = 0, xMax = 1.0;
  const yMin = 3.0, yMax = 5.6;
  
  const paddingL = 35;
  const paddingR = 15;
  const paddingT = 15;
  const paddingB = 25;
  
  const graphW = 300 - paddingL - paddingR;
  const graphH = 200 - paddingT - paddingB;
  
  function getSvgX(rf) {
    return paddingL + ((rf - xMin) / (xMax - xMin)) * graphW;
  }
  
  function getSvgY(logMW) {
    return paddingT + graphH - ((logMW - yMin) / (yMax - yMin)) * graphH;
  }
  
  let content = '';
  
  // Render grid vertical lines
  for (let xVal = 0.2; xVal <= 1.0; xVal += 0.2) {
    const x = getSvgX(xVal);
    content += `<line x1="${x}" y1="${paddingT}" x2="${x}" y2="${paddingT + graphH}" class="svg-grid-line" />`;
    content += `<text x="${x}" y="${paddingT + graphH + 12}" class="svg-axis-text" text-anchor="middle">${xVal.toFixed(1)}</text>`;
  }
  
  // Render grid horizontal lines
  for (let yVal = 3.5; yVal <= 5.5; yVal += 0.5) {
    const y = getSvgY(yVal);
    content += `<line x1="${paddingL}" y1="${y}" x2="${300 - paddingR}" y2="${y}" class="svg-grid-line" />`;
    const kd = Math.pow(10, yVal) / 1000;
    content += `<text x="${paddingL - 6}" y="${y + 3}" class="svg-axis-text" text-anchor="end">${kd.toFixed(0)}k</text>`;
  }
  
  content += `<line x1="${paddingL}" y1="${paddingT}" x2="${paddingL}" y2="${paddingT + graphH}" class="svg-axis" />`;
  content += `<line x1="${paddingL}" y1="${paddingT + graphH}" x2="${300 - paddingR}" y2="${paddingT + graphH}" class="svg-axis" />`;
  
  content += `<text x="${300 - paddingR}" y="${paddingT + graphH + 22}" class="svg-axis-text" text-anchor="end" font-weight="600">Movilidad (Rf)</text>`;
  content += `<text x="8" y="${paddingT - 4}" class="svg-axis-text" text-anchor="start" font-weight="600">MW (kDa)</text>`;
  
  const model = state.calibrationModel;
  let dPath = '';
  const curveSteps = 60;
  for (let i = 0; i <= curveSteps; i++) {
    const rf = xMin + (i / curveSteps) * (xMax - xMin);
    let logMW = yMin;
    if (model.type === 'linear') {
      logMW = model.m * rf + model.b;
    } else if (model.type === 'spline' && model.splineFn) {
      logMW = model.splineFn(rf);
    }
    logMW = Math.max(yMin, Math.min(yMax, logMW));
    const x = getSvgX(rf);
    const y = getSvgY(logMW);
    if (i === 0) dPath += `M ${x} ${y}`;
    else dPath += ` L ${x} ${y}`;
  }
  content += `<path d="${dPath}" class="svg-curve-line" />`;
  
  // Render sample bands (red)
  samplePoints.forEach((pt) => {
    const cx = getSvgX(pt.rf);
    const cy = getSvgY(pt.logMW);
    content += `<circle cx="${cx}" cy="${cy}" class="svg-point-unknown"><title>Carril ${pt.laneId} - ${(pt.mw / 1000).toFixed(1)} kDa</title></circle>`;
  });
  
  // Render marker standards (blue)
  points.forEach((pt) => {
    const cx = getSvgX(pt.rf);
    const cy = getSvgY(pt.logMW);
    content += `<circle cx="${cx}" cy="${cy}" r="4.5" class="svg-point-marker"><title>Carril ${pt.laneId} - ${(pt.mw / 1000).toFixed(1)} kDa</title></circle>`;
  });
  
  svg.innerHTML = content;
}

function updateLadderTable() {
  const ladder = state.ladders.find(l => l.id === state.selectedLadderId);
  if (!ladder) return;
  
  // The custom input container is now permanently visible in the sidebar layout.
  
  const markerLane = state.grid.lanes.find(l => l.isMarker);
  const assignedBands = markerLane ? markerLane.bands.filter(b => b.isMarkerBand) : [];
  
  if (ladder.id === 'custom' && ladder.weights.length === 0) {
    el.ladderTableBody.innerHTML = `
      <tr>
        <td colspan="3" style="text-align: center; color: var(--text-muted); font-size: 0.7rem; padding: 0.5rem 0;">
          No hay pesos definidos. Escríbelos arriba.
        </td>
      </tr>
    `;
    return;
  }
  
  // Reflect ladder assignment status from the first active marker lane (resolved above)
  
  el.ladderTableBody.innerHTML = ladder.weights.map((mw, idx) => {
    const isAssigned = idx < assignedBands.length;
    const bandName = `Banda ${idx + 1}`;
    const statusText = isAssigned ? `Asignada (Rf: ${assignedBands[idx].rf.toFixed(3)})` : 'No colocada';
    const rowClass = isAssigned ? 'assigned' : '';
    
    return `
      <tr class="${rowClass}">
        <td>${bandName}</td>
        <td>${(mw / 1000).toFixed(1)} kDa</td>
        <td>${statusText}</td>
      </tr>
    `;
  }).join('');
}

function updateResultsTable() {
  if (state.grid.lanes.length === 0 || state.activeTab !== 'results') return;
  
  let bandsList = [];
  state.grid.lanes.forEach((lane) => {
    if (!lane.isMarker) {
      lane.bands.forEach((band, idx) => {
        bandsList.push({
          laneId: lane.id + 1,
          bandIdx: idx + 1,
          rf: band.rf,
          mw: band.mw
        });
      });
    }
  });
  
  el.resultsCount.textContent = `${bandsList.length} bandas estimadas`;
  
  if (bandsList.length === 0) {
    el.resultsTableBody.innerHTML = `
      <tr>
        <td colspan="4" style="text-align: center; color: var(--text-muted); padding: 3rem; font-size: 0.85rem;">
          No hay bandas de muestra analizadas en este gel.
        </td>
      </tr>
    `;
    return;
  }
  
  el.resultsTableBody.innerHTML = bandsList.map(b => {
    const laneName = b.laneName || `Carril ${b.laneId}`;
    const mwDisplay = b.mw ? b.mw.toFixed(2) + ' kDa' : '-';
    return `
      <tr>
        <td><strong>${laneName}</strong></td>
        <td>Banda ${b.bandIdx}</td>
        <td>${b.rf.toFixed(3)}</td>
        <td style="color: var(--accent-cyan); font-weight: bold;">${mwDisplay}</td>
      </tr>
    `;
  }).join('');
}

// --- RENDER VISUALS ---
function render() {
  ctx.clearRect(0, 0, el.canvas.width, el.canvas.height);
  
  state.layers.forEach((lyr) => {
    if (lyr.opacity <= 0) return;
    
    const offscreen = document.createElement('canvas');
    offscreen.width = lyr.img.width;
    offscreen.height = lyr.img.height;
    const oCtx = offscreen.getContext('2d');
    
    oCtx.filter = `brightness(${lyr.brightness + 100}%) contrast(${lyr.contrast + 100}%) invert(${lyr.invert ? 1 : 0})`;
    oCtx.drawImage(lyr.img, 0, 0);
    
    ctx.save();
    ctx.globalAlpha = lyr.opacity;
    ctx.drawImage(offscreen, state.viewport.panX, state.viewport.panY, lyr.img.width * state.viewport.zoom, lyr.img.height * state.viewport.zoom);
    ctx.restore();
  });
  
  if (state.grid.lanes.length > 0) {
    state.grid.lanes.forEach((lane, laneIdx) => {
      const isSelected = laneIdx === state.selectedLaneIdx;
      
      const v0 = imageToViewport(lane.p0.x, lane.p0.y);
      const v1 = imageToViewport(lane.p1.x, lane.p1.y);
      const v2 = imageToViewport(lane.p2.x, lane.p2.y);
      
      ctx.save();
      ctx.lineWidth = isSelected ? 2.5 : 1.5;
      ctx.strokeStyle = isSelected ? 'rgba(0, 242, 254, 1)' : 'rgba(0, 242, 254, 0.8)';
      ctx.fillStyle = isSelected ? 'rgba(0, 242, 254, 0.05)' : 'rgba(0, 242, 254, 0.02)';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.8)';
      ctx.shadowBlur = 4;
      
      ctx.beginPath();
      const steps = 30;
      const leftBoundary = [];
      const rightBoundary = [];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const pt = getBezierPoint(lane.p0, lane.p1, lane.p2, t);
        const mt = 1 - t;
        const dx = 2 * mt * (lane.p1.x - lane.p0.x) + 2 * t * (lane.p2.x - lane.p1.x);
        const dy = 2 * mt * (lane.p1.y - lane.p0.y) + 2 * t * (lane.p2.y - lane.p1.y);
        const len = Math.sqrt(dx * dx + dy * dy);
        const nx = len > 0 ? -dy / len : -1;
        const ny = len > 0 ? dx / len : 0;
        
        const halfW = (lane.width !== undefined ? lane.width : state.grid.laneWidth) / 2;
        leftBoundary.push(imageToViewport(pt.x + nx * halfW, pt.y + ny * halfW));
        rightBoundary.push(imageToViewport(pt.x - nx * halfW, pt.y - ny * halfW));
      }
      ctx.moveTo(leftBoundary[0].x, leftBoundary[0].y);
      for (let i = 1; i <= steps; i++) ctx.lineTo(leftBoundary[i].x, leftBoundary[i].y);
      for (let i = steps; i >= 0; i--) ctx.lineTo(rightBoundary[i].x, rightBoundary[i].y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      
      ctx.save();
      ctx.strokeStyle = isSelected ? 'var(--accent-cyan)' : 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = isSelected ? 2.5 : 1.5;
      if (!isSelected) ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(v0.x, v0.y);
      ctx.quadraticCurveTo(v1.x, v1.y, v2.x, v2.y);
      ctx.stroke();
      ctx.restore();
      
      // Draw interactive MPM/Muestra Pill at the top of each lane
      const pillW = 56;
      const pillH = 16;
      const pillX = v0.x - pillW / 2;
      const pillY = v0.y - 28;
      
      ctx.save();
      // Draw rounded rect
      ctx.beginPath();
      const radius = 4;
      ctx.moveTo(pillX + radius, pillY);
      ctx.lineTo(pillX + pillW - radius, pillY);
      ctx.quadraticCurveTo(pillX + pillW, pillY, pillX + pillW, pillY + radius);
      ctx.lineTo(pillX + pillW, pillY + pillH - radius);
      ctx.quadraticCurveTo(pillX + pillW, pillY + pillH, pillX + pillW - radius, pillY + pillH);
      ctx.lineTo(pillX + radius, pillY + pillH);
      ctx.quadraticCurveTo(pillX, pillY + pillH, pillX, pillY + pillH - radius);
      ctx.lineTo(pillX, pillY + radius);
      ctx.quadraticCurveTo(pillX, pillY, pillX + radius, pillY);
      ctx.closePath();
      
      if (lane.isMarker) {
        ctx.fillStyle = 'rgba(0, 245, 212, 0.9)';
        ctx.strokeStyle = '#00f5d4';
        ctx.lineWidth = 1;
        ctx.fill();
        ctx.stroke();
        
        ctx.fillStyle = '#080c14';
        ctx.font = 'bold 9px Inter';
      } else {
        ctx.fillStyle = 'rgba(14, 20, 34, 0.85)';
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
        ctx.lineWidth = 1;
        ctx.fill();
        ctx.stroke();
        
        ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
        ctx.font = '9px Inter';
      }
      
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(lane.isMarker ? 'MPM' : 'Muestra', v0.x, pillY + pillH / 2);
      ctx.restore();

      // Lane Number Label drawn slightly higher
      ctx.fillStyle = isSelected ? 'var(--accent-cyan)' : 'rgba(255, 255, 255, 0.6)';
      ctx.font = 'bold 11px Inter';
      ctx.textAlign = 'center';
      const labelText = lane.isMarker ? `MK ${laneIdx + 1}` : `${laneIdx + 1}`;
      ctx.fillText(labelText, v0.x, v0.y - 36);
      
      // Draw warping handles only when tool is select
      if (state.activeTool === 'select') {
        const handleRadius = 6;
        ctx.save();
        ctx.fillStyle = '#0072ff';
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1.5;
        [
          { pt: v0, name: 'p0' },
          { pt: v2, name: 'p2' }
        ].forEach((h) => {
          ctx.beginPath();
          ctx.arc(h.pt.x, h.pt.y, handleRadius, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        });
        
        ctx.fillStyle = '#00f5d4';
        ctx.shadowBlur = 8;
        ctx.shadowColor = 'rgba(0, 245, 212, 0.6)';
        ctx.beginPath();
        ctx.arc(v1.x, v1.y, handleRadius + 1, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        
        if (isSelected) {
          const tMid = 0.5;
          const ptMid = getBezierPoint(lane.p0, lane.p1, lane.p2, tMid);
          const mtMid = 1 - tMid;
          const dxMid = 2 * mtMid * (lane.p1.x - lane.p0.x) + 2 * tMid * (lane.p2.x - lane.p1.x);
          const dyMid = 2 * mtMid * (lane.p1.y - lane.p0.y) + 2 * tMid * (lane.p2.y - lane.p1.y);
          const lenMid = Math.sqrt(dxMid * dxMid + dyMid * dyMid);
          const nxMid = lenMid > 0 ? -dyMid / lenMid : -1;
          const nyMid = lenMid > 0 ? dxMid / lenMid : 0;
          const halfWMid = (lane.width !== undefined ? lane.width : state.grid.laneWidth) / 2;
          
          const vLeft = imageToViewport(ptMid.x + nxMid * halfWMid, ptMid.y + nyMid * halfWMid);
          const vRight = imageToViewport(ptMid.x - nxMid * halfWMid, ptMid.y - nyMid * halfWMid);
          
          ctx.save();
          ctx.fillStyle = '#ff7043';
          ctx.strokeStyle = '#fff';
          ctx.lineWidth = 1.5;
          ctx.shadowBlur = 4;
          ctx.shadowColor = 'rgba(255, 112, 67, 0.6)';
          
          [vLeft, vRight].forEach(h => {
            ctx.beginPath();
            ctx.arc(h.x, h.y, 5, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          });
          ctx.restore();
        }
      }
      
      const bbox = getGridBoundingBox();
      const vBbox = bbox ? {
        minX: imageToViewport(bbox.minX, 0).x,
        maxX: imageToViewport(bbox.maxX, 0).x
      } : null;

      // Always draw bands if they exist
      lane.bands.forEach((band, bIdx) => {
        const pt = getBezierPoint(lane.p0, lane.p1, lane.p2, band.t);
        ctx.save();
        const mt = 1 - band.t;
        const dx = 2 * mt * (lane.p1.x - lane.p0.x) + 2 * band.t * (lane.p2.x - lane.p1.x);
        const dy = 2 * mt * (lane.p1.y - lane.p0.y) + 2 * band.t * (lane.p2.y - lane.p1.y);
        const len = Math.sqrt(dx * dx + dy * dy);
        const nx = len > 0 ? -dy / len : -1;
        const ny = len > 0 ? dx / len : 0;
        
        const halfW = (lane.width !== undefined ? lane.width : state.grid.laneWidth) / 2;
        const pLeft = imageToViewport(pt.x + nx * halfW, pt.y + ny * halfW);
        const pRight = imageToViewport(pt.x - nx * halfW, pt.y - ny * halfW);
        
        const isAnchor = state.rescueAnchor.active && state.rescueAnchor.laneIdx === laneIdx && state.rescueAnchor.bandIdx === bIdx;
        
        ctx.strokeStyle = band.isMarkerBand ? '#00f5d4' : (isAnchor ? '#c77dff' : '#ff3366');
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(pLeft.x, pLeft.y);
        ctx.lineTo(pRight.x, pRight.y);
        ctx.stroke();
        
        if (band.mw && vBbox) {
          const labelWidth = 35;
          let labelX;
          if (lane.isMarker) {
             labelX = Math.max(5, vBbox.minX - 50);
             ctx.beginPath();
             ctx.moveTo(pLeft.x, pLeft.y);
             ctx.lineTo(labelX + labelWidth, pLeft.y);
             ctx.strokeStyle = 'rgba(255,255,255,0.4)';
             ctx.lineWidth = 1;
             ctx.stroke();
          } else {
             labelX = Math.min(el.canvas.width - labelWidth - 5, vBbox.maxX + 15);
             ctx.beginPath();
             ctx.moveTo(pRight.x, pRight.y);
             ctx.lineTo(labelX, pRight.y);
             ctx.strokeStyle = 'rgba(255,255,255,0.4)';
             ctx.lineWidth = 1;
             ctx.stroke();
          }
          ctx.fillStyle = 'rgba(2, 4, 8, 0.85)';
          ctx.fillRect(labelX, pRight.y - 7, labelWidth, 13);
          ctx.fillStyle = '#fff';
          ctx.font = '8px Inter';
          ctx.textAlign = 'center';
          ctx.fillText(`${band.mw.toFixed(1)}k`, labelX + labelWidth/2, pRight.y + 2);
        }
        ctx.restore();
      });
    });
  }

  if (state.activeTool === 'select' && state.grid.lanes.length > 0) {
    const bbox = getGridBoundingBox();
    if (bbox) {
      const vTL = imageToViewport(bbox.minX, bbox.minY);
      const vTR = imageToViewport(bbox.maxX, bbox.minY);
      const vBL = imageToViewport(bbox.minX, bbox.maxY);
      const vBR = imageToViewport(bbox.maxX, bbox.maxY);
      
      ctx.save();
      ctx.strokeStyle = 'rgba(0, 242, 254, 0.4)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(vTL.x, vTL.y, vTR.x - vTL.x, vBL.y - vTL.y);
      
      ctx.fillStyle = 'var(--accent-cyan)';
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([]);
      
      const handleSize = 8;
      [vTL, vTR, vBL, vBR].forEach(h => {
        ctx.fillRect(h.x - handleSize/2, h.y - handleSize/2, handleSize, handleSize);
        ctx.strokeRect(h.x - handleSize/2, h.y - handleSize/2, handleSize, handleSize);
      });
      
      const moveHandleX = (vTL.x + vTR.x) / 2;
      const moveHandleY = vTL.y;
      ctx.fillStyle = '#ffb300';
      ctx.fillRect(moveHandleX - 10, moveHandleY - 10, 20, 20);
      ctx.strokeRect(moveHandleX - 10, moveHandleY - 10, 20, 20);
      ctx.fillStyle = '#000';
      ctx.font = '14px Inter';
      ctx.textAlign = 'center';
      ctx.fillText('☩', moveHandleX, moveHandleY + 5);
      
      ctx.restore();
    }
  }

  // Draw drag box when state.activeTool === 'draw_grid' && state.isDrawingGrid
  if (state.activeTool === 'draw_grid' && state.isDrawingGrid && state.drawGridStart && state.drawGridCurrent) {
    const vStart = imageToViewport(state.drawGridStart.x, state.drawGridStart.y);
    const vCurrent = imageToViewport(state.drawGridCurrent.x, state.drawGridCurrent.y);
    
    ctx.save();
    ctx.strokeStyle = 'var(--accent-cyan)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.fillStyle = 'rgba(0, 242, 254, 0.08)';
    
    const x = Math.min(vStart.x, vCurrent.x);
    const y = Math.min(vStart.y, vCurrent.y);
    const w = Math.abs(vStart.x - vCurrent.x);
    const h = Math.abs(vStart.y - vCurrent.y);
    
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);
    
    // Draw instructions near cursor
    ctx.fillStyle = '#fff';
    ctx.font = '11px Inter';
    ctx.fillText('Suelte el mouse para trazar la rejilla', vCurrent.x + 12, vCurrent.y + 12);
    ctx.restore();
  }
  
  // Draw top banner instructions in draw_grid mode
  if (state.activeTool === 'draw_grid') {
    ctx.save();
    ctx.fillStyle = 'rgba(8, 12, 20, 0.85)';
    ctx.strokeStyle = 'var(--accent-cyan)';
    ctx.lineWidth = 1;
    ctx.fillRect(10, 10, el.canvas.width - 20, 40);
    ctx.strokeRect(10, 10, el.canvas.width - 20, 40);
    
    ctx.fillStyle = '#00f2fe';
    ctx.font = 'bold 12px Inter';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('✏️ MODO DE TRAZADO: Haz clic y arrastra el mouse sobre el gel para dibujar la rejilla de carriles', el.canvas.width / 2, 30);
    ctx.restore();
  }
}

// --- EVENT BINDINGS CONTROLLER ---
function setupEventListeners() {
  window.addEventListener('resize', () => {
    resizeWorkspaceCanvas();
    render();
    drawDensitometryProfile();
  });
  
  // Help Modal binds
  el.helpBtn.addEventListener('click', () => el.helpModal.style.display = 'flex');
  el.helpModalClose.addEventListener('click', () => el.helpModal.style.display = 'none');
  el.helpModalOk.addEventListener('click', () => el.helpModal.style.display = 'none');
  
  // Top Navigation View Tabbing
  tabs.forEach(t => {
    t.btn.addEventListener('click', () => setTab(t.name));
  });
  
  // Centering Actions
  el.btnGlobalCenter.addEventListener('click', centerAndFitImage);
  el.btnZoomFitCenter.addEventListener('click', centerAndFitImage);
  
  // Dashboard Tile Buttons Click Listeners
  const tileBtns = [
    { id: 'menu-btn-layers', cardId: 'card-layers' },
    { id: 'menu-btn-filters', cardId: 'adjustments-card' },
    { id: 'menu-btn-grid', cardId: 'card-grid' },
    { id: 'menu-btn-calibration', cardId: 'card-calibration' },
    { id: 'menu-btn-reports', cardId: 'card-reports' }
  ];

  tileBtns.forEach(btnInfo => {
    const btn = document.getElementById(btnInfo.id);
    if (btn) {
      btn.addEventListener('click', () => showSidebarCard(btnInfo.cardId));
    }
  });

  // Back to Main Menu buttons Click Listeners
  document.querySelectorAll('.btn-back-to-menu').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      goBackToMainMenu();
    });
  });
  
  // Grid Config Modal binds
  el.btnOpenGridModal.addEventListener('click', () => el.gridConfigModal.style.display = 'flex');
  el.gridConfigModalClose.addEventListener('click', () => el.gridConfigModal.style.display = 'none');
  el.gridConfigModalCancel.addEventListener('click', () => el.gridConfigModal.style.display = 'none');
  el.btnRecreateGrid.addEventListener('click', generateGridFromModal);

  // Modal auto-detect sensitivity slider live label
  const modalSensSlider = document.getElementById('modal-detect-sensitivity');
  const modalSensVal = document.getElementById('modal-detect-sensitivity-val');
  if (modalSensSlider && modalSensVal) {
    modalSensSlider.addEventListener('input', () => {
      modalSensVal.textContent = modalSensSlider.value + '%';
    });
  }
  
  // Sidebar actions
  el.btnGridReset.addEventListener('click', recreateGridDefault);
  el.btnGridAlign.addEventListener('click', autoAlignLanes);
  
  // File upload zone
  el.browseBtn.addEventListener('click', () => el.fileInput.click());
  el.fileInput.addEventListener('change', (e) => {
    Array.from(e.target.files).forEach(addImageLayer);
  });
  
  el.dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    el.dropZone.style.borderColor = 'var(--accent-cyan)';
  });
  el.dropZone.addEventListener('dragleave', () => {
    el.dropZone.style.borderColor = 'var(--border-color)';
  });
  el.dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    el.dropZone.style.borderColor = 'var(--border-color)';
    if (e.dataTransfer.files.length > 0) {
      Array.from(e.dataTransfer.files).forEach(addImageLayer);
    }
  });
  
  // Visual contrast/brightness sliders
  const filters = [
    { input: el.filterBrightness, val: el.valBrightness, key: 'brightness', suffix: '%' },
    { input: el.filterContrast, val: el.valContrast, key: 'contrast', suffix: '%' }
  ];
  filters.forEach(f => {
    f.input.addEventListener('input', (e) => {
      const activeLyr = state.layers.find(l => l.id === state.selectedLayerId);
      if (activeLyr) {
        activeLyr[f.key] = parseInt(e.target.value);
        f.val.textContent = `${e.target.value}${f.suffix}`;
        render();
        drawDensitometryProfile();
      }
    });
  });
  
  el.filterInvert.addEventListener('change', (e) => {
    const activeLyr = state.layers.find(l => l.id === state.selectedLayerId);
    if (activeLyr) {
      activeLyr.invert = e.target.checked;
      render();
      drawDensitometryProfile();
    }
  });
  
  el.sliderLaneWidth.addEventListener('input', (e) => {
    const widthVal = parseInt(e.target.value);
    state.grid.laneWidth = widthVal;
    el.valLaneWidth.textContent = `${widthVal}px`;
    
    // Adjust currently selected lane width
    if (state.selectedLaneIdx !== null && state.grid.lanes[state.selectedLaneIdx]) {
      state.grid.lanes[state.selectedLaneIdx].width = widthVal;
      updateGridLanesListUI();
    }
    
    render();
    drawDensitometryProfile();
  });
  
  // Calibration preset and anchors
  el.ladderSelect.addEventListener('change', (e) => {
    state.selectedLadderId = e.target.value;
    updateLadderTable();
    calculateCalibration();
  });
  
  // Custom ladder textarea: shows placeholder, no crash if no 'custom' id
  const customTextarea = document.getElementById('custom-ladder-textarea');
  if (customTextarea) {
    customTextarea.value = '';
    // No listener needed here - saving is handled by btn-save-custom-ladder
  }
  
  el.btnAutoDetect.addEventListener('click', () => {
    if (state.selectedLaneIdx === null) return;
    const sensitivity = parseInt(el.sliderDetectSensitivity.value, 10);
    autoDetectBands(state.selectedLaneIdx, sensitivity);
    calculateCalibration();
    updateGridLanesListUI();
    drawDensitometryProfile();
    render();
  });

  // Lane navigator prev/next
  el.btnPrevLane.addEventListener('click', () => {
    if (state.grid.lanes.length === 0) return;
    state.selectedLaneIdx = (state.selectedLaneIdx - 1 + state.grid.lanes.length) % state.grid.lanes.length;
    updateGridLanesListUI();
    drawDensitometryProfile();
  });
  el.btnNextLane.addEventListener('click', () => {
    if (state.grid.lanes.length === 0) return;
    state.selectedLaneIdx = (state.selectedLaneIdx + 1) % state.grid.lanes.length;
    updateGridLanesListUI();
    drawDensitometryProfile();
  });

  el.btnSaveCustomLadder.addEventListener('click', () => {
    const name = el.customLadderName.value.trim() || 'Custom Ladder';
    const txt = document.getElementById('custom-ladder-textarea').value;
    const weights = txt.split(',')
      .map(s => parseFloat(s.trim()))
      .filter(n => !isNaN(n))
      .sort((a, b) => b - a); // sort descending
    
    if (weights.length > 0) {
      const newId = saveCustomLadder(name, weights);
      populateLadderSelect();
      el.ladderSelect.value = newId;
      el.ladderSelect.dispatchEvent(new Event('change'));
      el.customLadderName.value = '';
    }
  });

  // Export Results logicons
  el.btnExportCsv.addEventListener('click', exportToCSV);
  el.btnGenerateReport.addEventListener('click', openReportModal);
  el.reportModalClose.addEventListener('click', () => el.reportModal.style.display = 'none');
  el.reportBtnPrint.addEventListener('click', () => window.print());
  
  el.regressionTypeSelect.addEventListener('change', () => {
    calculateCalibration();
  });
  el.checkRescueAnchor.addEventListener('change', (e) => {
    state.rescueAnchor.active = e.target.checked;
    el.rescueAnchorGroup.style.display = e.target.checked ? 'flex' : 'none';
    calculateCalibration();
  });
  el.inputRescueAnchorMw.addEventListener('change', (e) => {
    state.rescueAnchor.mw = parseInt(e.target.value) || 50000;
    calculateCalibration();
  });
  
  // Toolbar selectors
  el.toolSelect.addEventListener('click', () => setTool('select'));
  el.toolPan.addEventListener('click', () => setTool('pan'));
  el.toolAddBand.addEventListener('click', () => setTool('add_band'));
  el.toolDeleteBand.addEventListener('click', () => setTool('delete_band'));
  
  el.btnZoomIn.addEventListener('click', () => {
    state.viewport.zoom *= 1.25;
    render();
  });
  el.btnZoomOut.addEventListener('click', () => {
    state.viewport.zoom /= 1.25;
    render();
  });
  
  // Canvas Mouse bindings
  el.canvas.addEventListener('mousedown', handleMouseDown);
  el.canvas.addEventListener('mousemove', handleMouseMove);
  window.addEventListener('mouseup', handleMouseUp);
  el.canvas.addEventListener('wheel', handleCanvasWheel);
  el.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
}

// --- CANVAS EVENTS CONTROLLERS ---
function handleMouseDown(e) {
  const coords = viewportToImage(e.clientX, e.clientY);
  
  // Middle click or drag mode shifts workspace
  if (state.activeTool === 'pan' || e.button === 1) {
    state.viewport.isDragging = true;
    state.viewport.dragStart.x = e.clientX - state.viewport.panX;
    state.viewport.dragStart.y = e.clientY - state.viewport.panY;
    updateCanvasCursor();
    return;
  }
  
  // Drag grid tool drawing
  if (state.activeTool === 'draw_grid') {
    state.isDrawingGrid = true;
    state.drawGridStart = coords;
    state.drawGridCurrent = coords;
    updateCanvasCursor();
    render();
    return;
  }
  
  // Click on MPM pill directly on canvas
  let clickedPillLaneIdx = null;
  state.grid.lanes.forEach((lane, laneIdx) => {
    const v0 = imageToViewport(lane.p0.x, lane.p0.y);
    const pillW = 56;
    const pillH = 16;
    const pillX = v0.x - pillW / 2;
    const pillY = v0.y - 28;
    
    const rect = el.canvas.getBoundingClientRect();
    const scaleX = el.canvas.width / rect.width;
    const scaleY = el.canvas.height / rect.height;
    const clickCanvasX = (e.clientX - rect.left) * scaleX;
    const clickCanvasY = (e.clientY - rect.top) * scaleY;
    
    if (clickCanvasX >= pillX && clickCanvasX <= pillX + pillW &&
        clickCanvasY >= pillY && clickCanvasY <= pillY + pillH) {
      clickedPillLaneIdx = laneIdx;
    }
  });
  
  if (clickedPillLaneIdx !== null) {
    const lane = state.grid.lanes[clickedPillLaneIdx];
    lane.isMarker = !lane.isMarker;
    lane.bands.forEach((band) => {
      band.isMarkerBand = lane.isMarker;
    });
    calculateCalibration();
    updateGridLanesListUI();
    render();
    return;
  }
  
  if (state.activeTool === 'select') {
    const bbox = getGridBoundingBox();
    if (bbox) {
      const handleRadiusFrame = 12 / state.viewport.zoom;
      if (distance(coords, {x: bbox.minX, y: bbox.minY}) < handleRadiusFrame) {
        state.interaction.draggedFrameCorner = 'TL';
      } else if (distance(coords, {x: bbox.maxX, y: bbox.minY}) < handleRadiusFrame) {
        state.interaction.draggedFrameCorner = 'TR';
      } else if (distance(coords, {x: bbox.minX, y: bbox.maxY}) < handleRadiusFrame) {
        state.interaction.draggedFrameCorner = 'BL';
      } else if (distance(coords, {x: bbox.maxX, y: bbox.maxY}) < handleRadiusFrame) {
        state.interaction.draggedFrameCorner = 'BR';
      } else if (distance(coords, {x: (bbox.minX + bbox.maxX)/2, y: bbox.minY}) < handleRadiusFrame * 2) {
        state.interaction.draggedFrameCenter = true;
      }
      
      if (state.interaction.draggedFrameCorner || state.interaction.draggedFrameCenter) {
        state.interaction.initialBox = bbox;
        state.interaction.initialMouse = coords;
        state.interaction.initialLanes = state.grid.lanes.map(l => ({
          id: l.id,
          p0: { ...l.p0 },
          p1: { ...l.p1 },
          p2: { ...l.p2 }
        }));
        return;
      }
    }
    
    if (state.selectedLaneIdx !== null) {
      const lane = state.grid.lanes[state.selectedLaneIdx];
      const tMid = 0.5;
      const ptMid = getBezierPoint(lane.p0, lane.p1, lane.p2, tMid);
      const mtMid = 1 - tMid;
      const dxMid = 2 * mtMid * (lane.p1.x - lane.p0.x) + 2 * tMid * (lane.p2.x - lane.p1.x);
      const dyMid = 2 * mtMid * (lane.p1.y - lane.p0.y) + 2 * tMid * (lane.p2.y - lane.p1.y);
      const lenMid = Math.sqrt(dxMid * dxMid + dyMid * dyMid);
      const nxMid = lenMid > 0 ? -dyMid / lenMid : -1;
      const nyMid = lenMid > 0 ? dxMid / lenMid : 0;
      const halfWMid = (lane.width !== undefined ? lane.width : state.grid.laneWidth) / 2;
      
      const pLeft = { x: ptMid.x + nxMid * halfWMid, y: ptMid.y + nyMid * halfWMid };
      const pRight = { x: ptMid.x - nxMid * halfWMid, y: ptMid.y - nyMid * halfWMid };
      
      if (distance(coords, pLeft) < 10 / state.viewport.zoom || distance(coords, pRight) < 10 / state.viewport.zoom) {
        state.interaction.draggedLaneWidth = {
          laneIdx: state.selectedLaneIdx,
          ptMid: ptMid,
          nx: nxMid,
          ny: nyMid
        };
        return;
      }
    }

    const handleRadius = 12;
    let selectedHandle = null;
    
    state.grid.lanes.forEach((lane, laneIdx) => {
      ['p0', 'p1', 'p2'].forEach((hName) => {
        if (distance(coords, lane[hName]) < handleRadius / state.viewport.zoom) {
          selectedHandle = { laneIdx, handleName: hName };
        }
      });
    });
    
    if (selectedHandle) {
      state.interaction.draggedHandle = selectedHandle;
      state.selectedLaneIdx = selectedHandle.laneIdx;
      updateGridLanesListUI();
      updateLaneDiagnosticUI();
    } else {
      // Find and select closest lane from curve click
      let closestLaneIdx = null;
      let minDistance = 25;
      state.grid.lanes.forEach((lane, laneIdx) => {
        const tVal = findClosestT(lane.p0, lane.p1, lane.p2, coords);
        const curvePt = getBezierPoint(lane.p0, lane.p1, lane.p2, tVal);
        const dist = distance(coords, curvePt);
        if (dist < minDistance) {
          minDistance = dist;
          closestLaneIdx = laneIdx;
        }
      });
      
      if (closestLaneIdx !== null) {
        state.selectedLaneIdx = closestLaneIdx;
        updateGridLanesListUI();
        updateLaneDiagnosticUI();
        render();
      }
    }
  } else if (state.activeTool === 'add_band') {
    let clickedLaneIdx = null;
    let clickTVal = 0;
    let minDistance = Infinity;
    
    state.grid.lanes.forEach((lane, laneIdx) => {
      const tVal = findClosestT(lane.p0, lane.p1, lane.p2, coords);
      const curvePt = getBezierPoint(lane.p0, lane.p1, lane.p2, tVal);
      const dist = distance(coords, curvePt);
      
      const laneWidthVal = lane.width !== undefined ? lane.width : state.grid.laneWidth;
      if (dist < laneWidthVal / 2 && dist < minDistance) {
        minDistance = dist;
        clickedLaneIdx = laneIdx;
        clickTVal = tVal;
      }
    });
    
    if (clickedLaneIdx !== null) {
      const lane = state.grid.lanes[clickedLaneIdx];
      const totalLen = getBezierLength(lane.p0, lane.p1, lane.p2, 1.0);
      const bandLen = getBezierLength(lane.p0, lane.p1, lane.p2, clickTVal);
      const rf = totalLen > 0 ? bandLen / totalLen : clickTVal;
      
      const newBand = {
        t: clickTVal,
        rf: rf,
        mw: null,
        isMarkerBand: lane.isMarker, // dynamic based on lane marker status!
        assignedWeight: null
      };
      
      lane.bands.push(newBand);
      lane.bands.sort((a, b) => a.rf - b.rf);
      
      state.selectedLaneIdx = clickedLaneIdx;
      updateGridLanesListUI();
      
      if (state.rescueAnchor.active && state.rescueAnchor.laneIdx === null) {
        state.rescueAnchor.laneIdx = clickedLaneIdx;
        state.rescueAnchor.bandIdx = lane.bands.indexOf(newBand);
      }
      
      calculateCalibration();
      updateLaneDiagnosticUI();
      render();
    }
  } else if (state.activeTool === 'delete_band') {
    deleteClosestBand(coords);
  }
}

function handleMouseMove(e) {
  const coords = viewportToImage(e.clientX, e.clientY);
  el.canvasCoords.textContent = `X: ${Math.round(coords.x)}, Y: ${Math.round(coords.y)}`;
  
  if (state.viewport.isDragging) {
    state.viewport.panX = e.clientX - state.viewport.dragStart.x;
    state.viewport.panY = e.clientY - state.viewport.dragStart.y;
    render();
    return;
  }
  
  if (state.activeTool === 'draw_grid' && state.isDrawingGrid) {
    state.drawGridCurrent = coords;
    render();
    return;
  }
  
  if (state.activeTool === 'select' && state.interaction.draggedFrameCenter) {
    const dx = coords.x - state.interaction.initialMouse.x;
    const dy = coords.y - state.interaction.initialMouse.y;
    
    state.grid.lanes.forEach((lane, idx) => {
      const iLane = state.interaction.initialLanes[idx];
      ['p0', 'p1', 'p2'].forEach(p => {
        lane[p].x = iLane[p].x + dx;
        lane[p].y = iLane[p].y + dy;
      });
    });
    
    calculateCalibration();
    render();
    drawDensitometryProfile();
    return;
  }
  
  if (state.activeTool === 'select' && state.interaction.draggedFrameCorner) {
    const corner = state.interaction.draggedFrameCorner;
    const iBox = state.interaction.initialBox;
    
    let anchorX, anchorY;
    if (corner === 'TL') { anchorX = iBox.maxX; anchorY = iBox.maxY; }
    else if (corner === 'TR') { anchorX = iBox.minX; anchorY = iBox.maxY; }
    else if (corner === 'BL') { anchorX = iBox.maxX; anchorY = iBox.minY; }
    else if (corner === 'BR') { anchorX = iBox.minX; anchorY = iBox.minY; }
    
    const wOrig = corner === 'TL' || corner === 'BL' ? anchorX - iBox.minX : iBox.maxX - anchorX;
    const hOrig = corner === 'TL' || corner === 'TR' ? anchorY - iBox.minY : iBox.maxY - anchorY;
    
    const wNew = corner === 'TL' || corner === 'BL' ? anchorX - coords.x : coords.x - anchorX;
    const hNew = corner === 'TL' || corner === 'TR' ? anchorY - coords.y : coords.y - anchorY;
    
    const scaleX = Math.max(0.1, wOrig !== 0 ? wNew / wOrig : 1);
    const scaleY = Math.max(0.1, hOrig !== 0 ? hNew / hOrig : 1);
    
    state.grid.lanes.forEach((lane, idx) => {
      const iLane = state.interaction.initialLanes[idx];
      ['p0', 'p1', 'p2'].forEach(p => {
        lane[p].x = anchorX + (iLane[p].x - anchorX) * scaleX;
        lane[p].y = anchorY + (iLane[p].y - anchorY) * scaleY;
      });
    });
    
    calculateCalibration();
    render();
    drawDensitometryProfile();
    return;
  }
  
  if (state.activeTool === 'select' && state.interaction.draggedLaneWidth) {
    const wData = state.interaction.draggedLaneWidth;
    const lane = state.grid.lanes[wData.laneIdx];
    
    const vx = coords.x - wData.ptMid.x;
    const vy = coords.y - wData.ptMid.y;
    const proj = vx * wData.nx + vy * wData.ny;
    const newHalfW = Math.abs(proj);
    
    lane.width = Math.max(5, Math.min(300, newHalfW * 2));
    
    if (wData.laneIdx === state.selectedLaneIdx) {
      el.sliderLaneWidth.value = lane.width;
      el.valLaneWidth.textContent = `${Math.round(lane.width)}px`;
    }
    
    render();
    drawDensitometryProfile();
    return;
  }

  // Handle cursor changes for corners and widths
  if (state.activeTool === 'select' && !state.viewport.isDragging) {
    let cursor = 'default';
    const bbox = getGridBoundingBox();
    if (bbox) {
      const hr = 12 / state.viewport.zoom;
      if (distance(coords, {x: bbox.minX, y: bbox.minY}) < hr || distance(coords, {x: bbox.maxX, y: bbox.maxY}) < hr) {
        cursor = 'nwse-resize';
      } else if (distance(coords, {x: bbox.maxX, y: bbox.minY}) < hr || distance(coords, {x: bbox.minX, y: bbox.maxY}) < hr) {
        cursor = 'nesw-resize';
      } else if (distance(coords, {x: (bbox.minX + bbox.maxX)/2, y: bbox.minY}) < hr * 2) {
        cursor = 'move';
      }
    }
    if (cursor === 'default' && state.selectedLaneIdx !== null) {
      const lane = state.grid.lanes[state.selectedLaneIdx];
      const tMid = 0.5;
      const ptMid = getBezierPoint(lane.p0, lane.p1, lane.p2, tMid);
      const mtMid = 1 - tMid;
      const dxMid = 2 * mtMid * (lane.p1.x - lane.p0.x) + 2 * tMid * (lane.p2.x - lane.p1.x);
      const dyMid = 2 * mtMid * (lane.p1.y - lane.p0.y) + 2 * tMid * (lane.p2.y - lane.p1.y);
      const lenMid = Math.sqrt(dxMid * dxMid + dyMid * dyMid);
      const nxMid = lenMid > 0 ? -dyMid / lenMid : -1;
      const nyMid = lenMid > 0 ? dxMid / lenMid : 0;
      const halfWMid = (lane.width !== undefined ? lane.width : state.grid.laneWidth) / 2;
      const pLeft = { x: ptMid.x + nxMid * halfWMid, y: ptMid.y + nyMid * halfWMid };
      const pRight = { x: ptMid.x - nxMid * halfWMid, y: ptMid.y - nyMid * halfWMid };
      if (distance(coords, pLeft) < 10 / state.viewport.zoom || distance(coords, pRight) < 10 / state.viewport.zoom) {
        cursor = 'ew-resize';
      }
    }
    if (cursor !== 'default') {
      el.canvas.style.cursor = cursor;
    } else {
      updateCanvasCursor();
    }
  }

  if (state.activeTool === 'select' && state.interaction.draggedHandle) {
    const handle = state.interaction.draggedHandle;
    const lane = state.grid.lanes[handle.laneIdx];
    
    if (handle.handleName === 'p0') {
      lane.p0.x = coords.x;
      lane.p0.y = coords.y;
    } else if (handle.handleName === 'p1') {
      lane.p1.x = coords.x;
      lane.p1.y = coords.y;
    } else if (handle.handleName === 'p2') {
      lane.p2.x = coords.x;
      lane.p2.y = coords.y;
    }
    
    // Dynamically recalculate estimated weights as nodes warp
    calculateCalibration();
    render();
    drawDensitometryProfile();
  }
}

function handleMouseUp() {
  state.viewport.isDragging = false;
  state.interaction.draggedHandle = null;
  state.interaction.draggedFrameCorner = null;
  state.interaction.draggedFrameCenter = null;
  
  if (state.interaction.draggedLaneWidth) {
    state.interaction.draggedLaneWidth = null;
    updateGridLanesListUI();
  }
  
  updateCanvasCursor();
  
  if (state.activeTool === 'draw_grid' && state.isDrawingGrid) {
    state.isDrawingGrid = false;
    
    const xStart = Math.min(state.drawGridStart.x, state.drawGridCurrent.x);
    const xEnd = Math.max(state.drawGridStart.x, state.drawGridCurrent.x);
    const yTop = Math.min(state.drawGridStart.y, state.drawGridCurrent.y);
    const yBottom = Math.max(state.drawGridStart.y, state.drawGridCurrent.y);
    
    if (Math.abs(xEnd - xStart) > 10 && Math.abs(yBottom - yTop) > 10) {
      const cfg = state.pendingGridConfig || { numLanes: 10, mpmPattern: 'first', laneWidth: 200 };
      const lanesCount = cfg.numLanes;
      const mpmConfig = cfg.mpmPattern;
      const laneWidth = cfg.laneWidth;
      
      const lanes = [];
      for (let i = 0; i < lanesCount; i++) {
        // Offset lane centers inward by half-laneWidth so grid fits INSIDE the drawn rectangle
        const halfW = laneWidth / 2;
        const usableWidth = (xEnd - xStart) - laneWidth; // subtract one full lane width
        const fraction = lanesCount > 1 ? i / (lanesCount - 1) : 0.5;
        const x = (xStart + halfW) + usableWidth * fraction;
        
        let isMarker = false;
        if (mpmConfig === 'first') {
          isMarker = (i === 0);
        } else if (mpmConfig === 'first_last') {
          isMarker = (i === 0 || i === lanesCount - 1);
        } else if (mpmConfig === 'custom') {
          isMarker = (i === 0);
        }
        
        lanes.push({
          id: i,
          name: `Carril ${i + 1}`,
          p0: { x: x, y: yTop },
          p1: { x: x, y: (yTop + yBottom) / 2 },
          p2: { x: x, y: yBottom },
          bands: [],
          isMarker: isMarker,
          width: laneWidth
        });
      }
      
      state.grid.lanes = lanes;
      state.selectedLaneIdx = 0;
      
      // Show Card 3 (Rejilla) in dashboard menu
      showSidebarCard('card-grid');
      
      updateGridLanesListUI();
      updateLaneDiagnosticUI();
      calculateCalibration();
      
      // Auto-detect bands if requested from modal
      if (cfg.autoDetect) {
        const sensitivity = cfg.autoDetectSensitivity || 50;
        state.grid.lanes.forEach((lane, idx) => {
          autoDetectBands(idx, sensitivity);
        });
        // Sync slider UI
        if (el.sliderDetectSensitivity) el.sliderDetectSensitivity.value = sensitivity;
        calculateCalibration();
        updateGridLanesListUI();
      }
      
      setTool('select');
    } else {
      setTool('select');
    }
    render();
  }
}

function handleCanvasWheel(e) {
  e.preventDefault();
  const zoomFactor = 1.1;
  const coords = viewportToImage(e.clientX, e.clientY);
  
  if (e.deltaY < 0) state.viewport.zoom *= zoomFactor;
  else state.viewport.zoom /= zoomFactor;
  
  state.viewport.zoom = Math.max(0.1, Math.min(10.0, state.viewport.zoom));
  state.viewport.panX = e.clientX - coords.x * state.viewport.zoom;
  state.viewport.panY = e.clientY - coords.y * state.viewport.zoom;
  render();
}

function deleteClosestBand(coords) {
  let closestLaneIdx = null;
  let closestBandIdx = null;
  let minDist = 15;
  
  state.grid.lanes.forEach((lane, laneIdx) => {
    lane.bands.forEach((band, bIdx) => {
      const pt = getBezierPoint(lane.p0, lane.p1, lane.p2, band.t);
      const dist = distance(coords, pt);
      if (dist < minDist) {
        minDist = dist;
        closestLaneIdx = laneIdx;
        closestBandIdx = bIdx;
      }
    });
  });
  
  if (closestLaneIdx !== null && closestBandIdx !== null) {
    if (state.rescueAnchor.active && state.rescueAnchor.laneIdx === closestLaneIdx && state.rescueAnchor.bandIdx === closestBandIdx) {
      state.rescueAnchor.laneIdx = null;
      state.rescueAnchor.bandIdx = null;
    }
    
    state.grid.lanes[closestLaneIdx].bands.splice(closestBandIdx, 1);
    if (state.rescueAnchor.active && state.rescueAnchor.laneIdx === closestLaneIdx) {
      if (state.rescueAnchor.bandIdx > closestBandIdx) state.rescueAnchor.bandIdx--;
    }
    
    calculateCalibration();
    updateLaneDiagnosticUI();
    updateGridLanesListUI();
    render();
  }
}

// --- CSV EXPORTER ---
function exportToCSV() {
  if (state.grid.lanes.length === 0) return;
  
  let csvContent = "data:text/csv;charset=utf-8,";
  csvContent += "Carril,Banda,Es_Marcador,Movilidad_Rf,Peso_MW_Dalton\r\n";
  
  state.grid.lanes.forEach((lane) => {
    lane.bands.forEach((band, idx) => {
      const mwStr = band.mw ? band.mw.toFixed(0) : "No_Calibrada";
      csvContent += `${lane.id + 1},Banda_${idx + 1},${lane.isMarker ? 'Si' : 'No'},${band.rf.toFixed(4)},${mwStr}\r\n`;
    });
  });
  
  const encodedUri = encodeURI(csvContent);
  const link = document.createElement("a");
  link.setAttribute("href", encodedUri);
  link.setAttribute("download", `gelwarp_analysis_report.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

// --- TECHNICAL REPORT LAYOUTS ---
function openReportModal() {
  if (state.grid.lanes.length === 0) return;
  
  const d = new Date();
  el.reportDate.textContent = `${d.getDate()}/${d.getMonth()+1}/${d.getFullYear()}`;
  
  el.reportFitModel.textContent = state.calibrationModel.calibrated 
    ? (state.calibrationModel.type === 'linear' ? 'Regresión Log-Lineal' : 'Splines Cúbicos') 
    : 'No calibrado';
  el.reportFitR2.textContent = state.calibrationModel.calibrated 
    ? state.calibrationModel.r2.toFixed(4) 
    : '--';
  el.reportFitLanes.textContent = state.grid.lanes.length;
  
  let bandRowsHTML = '';
  let count = 0;
  state.grid.lanes.forEach((lane) => {
    lane.bands.forEach((band, idx) => {
      count++;
      const isPattern = lane.isMarker;
      const mwLabel = band.mw ? (band.mw / 1000).toFixed(1) + ' kDa' : 'Pendiente';
      const labelPrefix = isPattern ? `MPM (Carril ${lane.id + 1})` : `Carril ${lane.id + 1}`;
      
      bandRowsHTML += `
        <tr>
          <td><strong>${labelPrefix}</strong></td>
          <td>Banda ${idx + 1}</td>
          <td>${band.rf.toFixed(3)}</td>
          <td style="color: ${isPattern ? 'var(--accent-green)' : 'var(--accent-cyan)'}; font-weight: bold;">
            ${mwLabel}
          </td>
        </tr>
      `;
    });
  });
  
  if (count === 0) {
    bandRowsHTML = `<tr><td colspan="4" style="text-align: center; color: var(--text-muted);">No hay bandas marcadas para el reporte.</td></tr>`;
  }
  
  el.reportBandsTableBody.innerHTML = bandRowsHTML;
  el.reportModal.style.display = 'flex';
  
  drawReportCalibrationChart();
}

function drawReportCalibrationChart() {
  const svg = el.reportSvgChart;
  
  if (!state.calibrationModel.calibrated) {
    svg.innerHTML = `
      <text x="150" y="100" fill="var(--text-muted)" font-size="9" text-anchor="middle">
        Curva no disponible (faltan bandas marcadas)
      </text>
    `;
    return;
  }
  
  const points = [];
  state.grid.lanes.forEach((lane) => {
    if (lane.isMarker) {
      lane.bands.forEach((band) => {
        if (band.isMarkerBand && band.assignedWeight !== null) {
          points.push({
            rf: band.rf,
            logMW: Math.log10(band.assignedWeight),
            mw: band.assignedWeight,
            laneId: lane.id + 1
          });
        }
      });
    }
  });
  
  const samplePoints = [];
  state.grid.lanes.forEach((lane) => {
    if (!lane.isMarker) {
      lane.bands.forEach((band) => {
        if (band.mw) {
          samplePoints.push({
            rf: band.rf,
            logMW: Math.log10(band.mw),
            mw: band.mw,
            laneId: lane.id + 1
          });
        }
      });
    }
  });
  
  const xMin = 0, xMax = 1.0;
  const yMin = 0.5, yMax = 3.0;
  
  const paddingL = 35;
  const paddingR = 15;
  const paddingT = 15;
  const paddingB = 25;
  
  const graphW = 300 - paddingL - paddingR;
  const graphH = 200 - paddingT - paddingB;
  
  function getSvgX(rf) {
    return paddingL + ((rf - xMin) / (xMax - xMin)) * graphW;
  }
  function getSvgY(logMW) {
    return paddingT + graphH - ((logMW - yMin) / (yMax - yMin)) * graphH;
  }
  
  let content = '';
  
  for (let xVal = 0.2; xVal <= 1.0; xVal += 0.2) {
    const x = getSvgX(xVal);
    content += `<line x1="${x}" y1="${paddingT}" x2="${x}" y2="${paddingT + graphH}" stroke="rgba(255,255,255,0.03)" stroke-dasharray="2,2" />`;
    content += `<text x="${x}" y="${paddingT + graphH + 12}" fill="var(--text-muted)" font-size="9" text-anchor="middle">${xVal.toFixed(1)}</text>`;
  }
  
  for (let yVal = 1.0; yVal <= 3.0; yVal += 0.5) {
    const y = getSvgY(yVal);
    content += `<line x1="${paddingL}" y1="${y}" x2="${300 - paddingR}" y2="${y}" stroke="rgba(255,255,255,0.03)" stroke-dasharray="2,2" />`;
    const kd = Math.pow(10, yVal);
    content += `<text x="${paddingL - 6}" y="${y + 3}" fill="var(--text-muted)" font-size="9" text-anchor="end">${kd.toFixed(0)}k</text>`;
  }
  
  content += `<line x1="${paddingL}" y1="${paddingT}" x2="${paddingL}" y2="${paddingT + graphH}" stroke="var(--border-color)" />`;
  content += `<line x1="${paddingL}" y1="${paddingT + graphH}" x2="${300 - paddingR}" y2="${paddingT + graphH}" stroke="var(--border-color)" />`;
  
  const model = state.calibrationModel;
  let dPath = '';
  const curveSteps = 50;
  for (let i = 0; i <= curveSteps; i++) {
    const rf = xMin + (i / curveSteps) * (xMax - xMin);
    let logMW = yMin;
    if (model.type === 'linear') {
      logMW = model.m * rf + model.b;
    } else if (model.type === 'spline' && model.splineFn) {
      logMW = model.splineFn(rf);
    }
    logMW = Math.max(yMin, Math.min(yMax, logMW));
    const x = getSvgX(rf);
    const y = getSvgY(logMW);
    if (i === 0) dPath += `M ${x} ${y}`;
    else dPath += ` L ${x} ${y}`;
  }
  content += `<path d="${dPath}" fill="none" stroke="var(--accent-cyan)" stroke-width="1.5" />`;
  
  samplePoints.forEach((pt) => {
    const cx = getSvgX(pt.rf);
    const cy = getSvgY(pt.logMW);
    content += `<circle cx="${cx}" cy="${cy}" r="3.5" fill="#ff3366" stroke="#fff" stroke-width="0.75" />`;
  });
  
  points.forEach((pt) => {
    const cx = getSvgX(pt.rf);
    const cy = getSvgY(pt.logMW);
    content += `<circle cx="${cx}" cy="${cy}" r="4" fill="#0072ff" stroke="#fff" stroke-width="1" />`;
  });
  
  svg.innerHTML = content;
}

// Start Application robustly (handles deferred ES module loads)
if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
