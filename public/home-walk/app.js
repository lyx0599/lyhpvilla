import assets from './asset-list.js';

const tabs = [...document.querySelectorAll('[role="tab"]')];
const sceneButtons = [...document.querySelectorAll('[data-scene]')];
const loadingViewers = new WeakSet();
const scenarios = {
  daily: { house: assets.house, panorama: assets.vr, plan: 'round', label: '一楼客餐厅 · 平日讨论样板' },
  festival: {
    house: assets.festivalHouse, panorama: assets.festivalVR, plan: 'festival',
    label: '一楼客餐厅 · 过节十人样板', layout: assets.festivalLayout,
  },
};
const viewerNames = { walk: '步行样板', model: '模型', panorama: '全景' };
const stageTemplates = new Map();
let sceneName = new URLSearchParams(location.search).get('scene') === 'festival' ? 'festival' : 'daily';

for (const panel of document.querySelectorAll('#walk, #model, #panorama')) {
  const stage = panel.querySelector('.stage');
  stage.dataset.variant = 'daily';
  for (const control of stage.querySelectorAll('[id]')) control.dataset.control = control.id;
  stageTemplates.set(panel.id, stage.cloneNode(true));
}

function showWalkFallback(stage, scenario) {
  const fallback = stage.querySelector('.walk-fallback');
  fallback.hidden = false;
  if (assets[scenario.plan]) {
    const picture = fallback.querySelector('img');
    picture.src = assets[scenario.plan];
    picture.alt = scenario.label + '平面图';
    picture.hidden = false;
  }
}

function showPlanFallback() {
  selectTab(document.querySelector('#tab-plan'));
  selectScenePlan();
}

function showActiveStage(panel) {
  let stage = panel.querySelector(`[data-variant="${sceneName}"]`);
  if (!stage) {
    stage = stageTemplates.get(panel.id).cloneNode(true);
    stage.dataset.variant = sceneName;
    for (const control of stage.querySelectorAll('[id]')) control.id += '-festival';
    panel.append(stage);
  }
  for (const child of panel.querySelectorAll('[data-variant]')) child.hidden = child !== stage;
  const label = panel.querySelector('.sample-label') || stage.querySelector('.walk-label');
  label.textContent = scenarios[sceneName].label;
  return stage;
}

async function loadViewer(panel, stage, scenario) {
  if (loadingViewers.has(stage)) return;
  loadingViewers.add(stage);
  const name = viewerNames[panel.id];
  const asset = panel.id === 'panorama' ? scenario.panorama : scenario.house;
  const status = stage.querySelector('.status');
  if (!asset) {
    status.textContent = name + '待复核';
    if (panel.id === 'walk') showWalkFallback(stage, scenario);
    return;
  }

  try {
    const { showModel, showPanorama } = await import('./viewers.js');
    const show = panel.id === 'walk'
      ? (await import('./walk.js')).showWalk
      : { model: showModel, panorama: showPanorama }[panel.id];
    await show(stage, asset, (message) => {
      status.textContent = message;
    }, scenario.layout);
    status.hidden = true;
    stage.querySelector('.toolbar').hidden = false;
  } catch (error) {
    status.textContent = error.message === 'WebGL unavailable'
      ? '当前浏览器无法打开此视图'
      : name + '待复核';
    if (panel.id === 'walk') showWalkFallback(stage, scenario);
    if (panel.id === 'model' && !panel.hidden && !stage.hidden) showPlanFallback();
    if (!['WebGL unavailable', 'Gzip unavailable'].includes(error.message)) console.error(error);
  }
}

function selectTab(selected) {
  for (const tab of tabs) {
    const active = tab === selected;
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
    const panel = document.getElementById(tab.getAttribute('aria-controls'));
    panel.hidden = !active;
    if (active && panel.id !== 'plan') loadViewer(panel, showActiveStage(panel), scenarios[sceneName]);
  }
}

function selectScenePlan() {
  selectPlan(document.querySelector(`[data-plan="${scenarios[sceneName].plan}"]`));
}

function setScenario(name, updateUrl = false) {
  sceneName = name;
  for (const button of sceneButtons) button.setAttribute('aria-pressed', String(button.dataset.scene === name));
  if (updateUrl) {
    const url = new URL(location.href);
    if (name === 'festival') url.searchParams.set('scene', name);
    else url.searchParams.delete('scene');
    if (url.href !== location.href) history.pushState(null, '', url);
  }
  selectScenePlan();
  selectTab(tabs.find((tab) => tab.getAttribute('aria-selected') === 'true'));
}

for (const button of sceneButtons) button.addEventListener('click', () => {
  if (sceneName !== button.dataset.scene) setScenario(button.dataset.scene, true);
});
window.addEventListener('popstate', () => {
  const festival = new URLSearchParams(location.search).get('scene') === 'festival';
  setScenario(festival ? 'festival' : 'daily');
});

for (const [index, tab] of tabs.entries()) {
  tab.addEventListener('click', () => {
    selectTab(tab);
    if (tab.id === 'tab-walk') document.querySelector('#walk .stage:not([hidden]) canvas').focus({ preventScroll: true });
  });
  tab.addEventListener('keydown', (event) => {
    const last = tabs.length - 1;
    const destination = {
      ArrowRight: (index + 1) % tabs.length,
      ArrowLeft: (index + last) % tabs.length,
      Home: 0,
      End: last,
    }[event.key];

    if (destination === undefined) return;
    event.preventDefault();
    selectTab(tabs[destination]);
    tabs[destination].focus();
  });
}
let expandedStage;

function updateFullscreenButtons() {
  for (const button of document.querySelectorAll('.fullscreen')) {
    const stage = button.closest('.stage');
    const expanded = stage === document.fullscreenElement || stage === expandedStage;
    button.textContent = expanded ? '退出全屏' : '全屏';
    button.setAttribute('aria-label', expanded ? '退出全屏' : button.dataset.label ?? button.getAttribute('aria-label'));
  }
}

function closeExpandedStage() {
  expandedStage?.classList.remove('is-expanded');
  expandedStage = null;
  document.body.classList.remove('fullscreen-fallback');
  updateFullscreenButtons();
}

document.addEventListener('click', async (event) => {
  if (event.target.closest('[data-control="walk-to-plan"]')) showPlanFallback();
  const button = event.target.closest('.fullscreen');
  if (button) {
    button.dataset.label ??= button.getAttribute('aria-label');
    const stage = button.closest('.stage');
    if (document.fullscreenElement === stage) {
      await document.exitFullscreen();
    } else if (expandedStage === stage) {
      closeExpandedStage();
    } else {
      if (stage.requestFullscreen && document.fullscreenEnabled) {
        try {
          await stage.requestFullscreen();
          return;
        } catch {
          // The same controls stay available in the viewport fallback.
        }
      }
      expandedStage = stage;
      stage.classList.add('is-expanded');
      document.body.classList.add('fullscreen-fallback');
      updateFullscreenButtons();
    }
  }
});
document.addEventListener('fullscreenchange', updateFullscreenButtons);
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && expandedStage) closeExpandedStage();
});

const surface = document.querySelector('.plan-surface');
const image = document.querySelector('#plan-image');
const planStatus = document.querySelector('#plan .status');
const planToolbar = document.querySelector('#plan .toolbar');
const planIn = document.querySelector('#plan-in');
const planOut = document.querySelector('#plan-out');
const planReset = document.querySelector('#plan-reset');
const pointers = new Map();
const maxScale = 8;
let scale = 1;
let x = 0;
let y = 0;
let fitWidth = 0;
let fitHeight = 0;
let selectedPlan;

function positionPlan() {
  const maxX = Math.max(0, (fitWidth * scale - surface.clientWidth) / 2);
  const maxY = Math.max(0, (fitHeight * scale - surface.clientHeight) / 2);
  x = Math.max(-maxX, Math.min(maxX, x));
  y = Math.max(-maxY, Math.min(maxY, y));
  image.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px) scale(${scale})`;
  surface.classList.toggle('zoomed', maxX > 0 || maxY > 0);
  planIn.disabled = scale >= maxScale;
  planOut.disabled = planReset.disabled = scale <= 1;
}

function fitPlan() {
  if (image.hidden || !surface.clientWidth || !surface.clientHeight) return;
  const ratio = Math.min(surface.clientWidth / image.naturalWidth, surface.clientHeight / image.naturalHeight);
  fitWidth = image.naturalWidth * ratio;
  fitHeight = image.naturalHeight * ratio;
  image.style.width = fitWidth + 'px';
  image.style.height = fitHeight + 'px';
  positionPlan();
}

function resetPlan() {
  scale = 1;
  x = y = 0;
  positionPlan();
}

function zoomPlan(ratio, atX = 0, atY = 0) {
  const next = Math.max(1, Math.min(maxScale, scale * ratio));
  x = atX - (atX - x) * next / scale;
  y = atY - (atY - y) * next / scale;
  scale = next;
  positionPlan();
}

new ResizeObserver(fitPlan).observe(surface);
planIn.addEventListener('click', () => zoomPlan(1.4));
planOut.addEventListener('click', () => zoomPlan(1 / 1.4));
planReset.addEventListener('click', resetPlan);

function selectPlan(button) {
  const key = button.dataset.plan;
  selectedPlan = key;
  for (const choice of document.querySelectorAll('[data-plan]')) {
    choice.setAttribute('aria-pressed', String(choice === button));
  }

  image.hidden = planToolbar.hidden = true;
  planStatus.hidden = false;
  pointers.clear();
  surface.classList.remove('dragging');
  resetPlan();

  const url = assets[key];
  planStatus.textContent = url ? '正在加载图纸' : '图纸待复核';
  if (!url) return;

  const incoming = new Image();
  incoming.onload = () => {
    if (selectedPlan !== key) return;
    image.alt = button.textContent.trim();
    image.src = incoming.src;
    image.hidden = planToolbar.hidden = false;
    planStatus.hidden = true;
    fitPlan();
  };
  incoming.onerror = () => {
    if (selectedPlan === key) planStatus.textContent = '图纸待复核';
  };
  incoming.src = url;
}

for (const button of document.querySelectorAll('[data-plan]')) {
  if (button.dataset.plan === 'void') button.hidden = !assets.void;
  button.addEventListener('click', () => {
    const name = { round: 'daily', festival: 'festival' }[button.dataset.plan];
    if (name && name !== sceneName) setScenario(name, true);
    else selectPlan(button);
  });
}
if (sceneName === 'festival') setScenario(sceneName);
else {
  selectPlan(document.querySelector('[data-plan="overview"]'));
  selectTab(document.querySelector('#tab-walk'));
}

surface.addEventListener('pointerdown', (event) => {
  if (image.hidden || event.button !== 0 || pointers.size >= 2) return;
  surface.setPointerCapture(event.pointerId);
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
});

surface.addEventListener('pointermove', (event) => {
  const previous = pointers.get(event.pointerId);
  if (!previous) return;

  const point = { x: event.clientX, y: event.clientY };
  pointers.set(event.pointerId, point);
  surface.classList.toggle('dragging', scale > 1);
  if (pointers.size === 1) {
    x += point.x - previous.x;
    y += point.y - previous.y;
    positionPlan();
    return;
  }

  const other = [...pointers.entries()].find(([id]) => id !== event.pointerId)[1];
  const before = Math.hypot(previous.x - other.x, previous.y - other.y);
  const after = Math.hypot(point.x - other.x, point.y - other.y);
  const rect = surface.getBoundingClientRect();
  const centerX = (point.x + other.x) / 2 - rect.left - rect.width / 2;
  const centerY = (point.y + other.y) / 2 - rect.top - rect.height / 2;
  x += (point.x - previous.x) / 2;
  y += (point.y - previous.y) / 2;
  zoomPlan(after / Math.max(1, before), centerX, centerY);
});

for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  surface.addEventListener(type, (event) => {
    pointers.delete(event.pointerId);
    if (!pointers.size) surface.classList.remove('dragging');
  });
}

surface.addEventListener('wheel', (event) => {
  if (image.hidden || (!event.ctrlKey && !event.metaKey && !document.fullscreenElement && !expandedStage)) {
    return;
  }
  event.preventDefault();
  const rect = surface.getBoundingClientRect();
  zoomPlan(
    Math.exp(-event.deltaY * 0.005),
    event.clientX - rect.left - rect.width / 2,
    event.clientY - rect.top - rect.height / 2,
  );
}, { passive: false });
