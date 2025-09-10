// ======== DOM refs ========
const form = document.getElementById("search-form");
const queryInput = document.getElementById("query");
const passageRefEl = document.getElementById("passageRef");
const passageEl = document.getElementById("passage");
const overlay = document.getElementById("overlay");
const laserDot = document.getElementById("laserDot");

const toolButtons = [...document.querySelectorAll(".tool")];
const sizeInput = document.getElementById("size");
const opacityInput = document.getElementById("opacity");
const colorInput = document.getElementById("color");
const undoBtn = document.getElementById("undo");
const redoBtn = document.getElementById("redo");
const clearBtn = document.getElementById("clear");
const fontSizeInput = document.getElementById("fontSize");
const toggleThemeBtn = document.getElementById("toggleTheme");
const streamModeBtn = document.getElementById("streamMode");
const saveBtn = document.getElementById("save");
const loadBtn = document.getElementById("load");
const exportBtn = document.getElementById("exportPNG");

// ======== App state ========
const state = {
  tool: "highlighter", // pen | highlighter | eraser | laser
  size: parseInt(sizeInput.value, 10) || 8,
  color: colorInput.value || "#ffff00",
  opacity: parseFloat(document.getElementById("opacity").value) || 0.35,
  drawing: false,
  paths: [], // for undo/redo
  redoStack: [],
  currentPath: null
};

// ======== Canvas setup ========
const ctx = overlay.getContext("2d", { willReadFrequently: true });

function resizeCanvasToContent() {
  // Match canvas to the .page inner content box
  const rect = overlay.getBoundingClientRect();
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  overlay.width = Math.floor(rect.width * dpr);
  overlay.height = Math.floor(rect.height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  redrawAll();
}

// Recompute after layout changes
const resizeObserver = new ResizeObserver(resizeCanvasToContent);
resizeObserver.observe(document.getElementById("page"));
window.addEventListener("resize", resizeCanvasToContent);

// ======== Tools ========
function setTool(name) {
  state.tool = name;
  toolButtons.forEach(b => b.classList.toggle("active", b.dataset.tool === name));
  if (name === "laser") {
    overlay.style.pointerEvents = "none";
  } else {
    overlay.style.pointerEvents = "auto";
  }
}
toolButtons.forEach(b => b.addEventListener("click", () => setTool(b.dataset.tool)));

sizeInput.addEventListener("input", () => (state.size = parseInt(sizeInput.value, 10)));
opacityInput.addEventListener("input", () => state.opacity = parseFloat(opacityInput.value));
colorInput.addEventListener("input", () => (state.color = colorInput.value));

// ======== Drawing model ========
function beginPathAt(x, y) {
  const style = toolStyle();
  state.currentPath = { tool: state.tool, size: state.size, color: state.color, points: [{ x, y }], style };
  state.paths.push(state.currentPath);
  state.redoStack = [];
}

function addPoint(x, y) {
  state.currentPath.points.push({ x, y });
  drawIncrement(state.currentPath);
}

function endPath() {
  state.currentPath = null;
}

function toolStyle(path = null) {
  const tool = (path?.tool) || state.tool;
  const size = (path?.size) || state.size;
  const color = (path?.color) || state.color;

  switch (tool) {
    case "pen":
      return { strokeStyle: color, lineWidth: size, lineCap: "round", lineJoin: "round", composite: "source-over", globalAlpha: 1 };
    case "highlighter":
      return { strokeStyle: color, lineWidth: Math.max(size * 2, 10), lineCap: "round", lineJoin: "round", composite: "multiply", globalAlpha: state.opacity*0.1 };
    case "eraser":
      return { strokeStyle: "rgba(0,0,0,1)", lineWidth: Math.max(size * 2, 14), lineCap: "round", lineJoin: "round", composite: "destination-out", globalAlpha: 1 };
    default:
      return { strokeStyle: color, lineWidth: size, lineCap: "round", lineJoin: "round", composite: "source-over", globalAlpha: 1 };
  }
}

function drawPath(path) {
  const style = path.style || toolStyle(path);
  ctx.save();
  ctx.globalCompositeOperation = style.composite;
  ctx.globalAlpha = style.globalAlpha;
  ctx.strokeStyle = style.strokeStyle;
  ctx.lineWidth = style.lineWidth;
  ctx.lineCap = style.lineCap;
  ctx.lineJoin = style.lineJoin;

  ctx.beginPath();
  const pts = path.points;
  if (!pts.length) { ctx.restore(); return; }
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i];
    ctx.lineTo(p.x, p.y);
  }
  ctx.stroke();
  ctx.restore();
}

function drawIncrement(path) {
  // For performance, draw only the latest segment
  drawPath(path);
}

function redrawAll() {
  ctx.clearRect(0, 0, overlay.width, overlay.height);
  for (const p of state.paths) drawPath(p);
}

// ======== Mouse / Pointer events ========
function relativePos(evt) {
  const rect = overlay.getBoundingClientRect();
  return { x: evt.clientX - rect.left, y: evt.clientY - rect.top };
}

overlay.addEventListener("pointerdown", (e) => {
  if (state.tool === "laser") return;
  overlay.setPointerCapture(e.pointerId);
  state.drawing = true;
  const { x, y } = relativePos(e);
  beginPathAt(x, y);
});

overlay.addEventListener("pointermove", (e) => {
  if (state.tool === "laser") {
    const { x, y } = relativePos(e);
    laserDot.hidden = false;
    laserDot.style.left = `${x}px`;
    laserDot.style.top = `${y}px`;
    scheduleLaserHide();
    return;
  }
  if (!state.drawing) return;
  const { x, y } = relativePos(e);
  addPoint(x, y);
});

overlay.addEventListener("pointerup", (e) => {
  if (state.tool === "laser") return;
  state.drawing = false;
  overlay.releasePointerCapture(e.pointerId);
  endPath();
});

overlay.addEventListener("pointerleave", () => { state.drawing = false; });

// Laser auto-hide
let laserHideTimer = null;
function scheduleLaserHide() {
  if (laserHideTimer) clearTimeout(laserHideTimer);
  laserHideTimer = setTimeout(() => (laserDot.hidden = true), 600);
}

// ======== Undo / Redo / Clear ========
undoBtn.addEventListener("click", () => {
  if (!state.paths.length) return;
  state.redoStack.push(state.paths.pop());
  redrawAll();
});
redoBtn.addEventListener("click", () => {
  if (!state.redoStack.length) return;
  state.paths.push(state.redoStack.pop());
  redrawAll();
});
clearBtn.addEventListener("click", () => {
  state.paths = [];
  state.redoStack = [];
  redrawAll();
});

// Keyboard shortcuts
window.addEventListener("keydown", (e) => {
  const active = document.activeElement;
  if (active && (active.tagName === "INPUT" || active.tagName === "TEXTAREA")) return;
  if (e.key.toLowerCase() === "p") setTool("pen");
  if (e.key.toLowerCase() === "h") setTool("highlighter");
  if (e.key.toLowerCase() === "e") setTool("eraser");
  if (e.key.toLowerCase() === "l") setTool("laser");
  if (e.key.toLowerCase() === "t") toggleTheme();
  if (e.ctrlKey && e.key.toLowerCase() === "z") { e.preventDefault(); undoBtn.click(); }
  if (e.ctrlKey && e.key.toLowerCase() === "y") { e.preventDefault(); redoBtn.click(); }
});

// ======== Theme / Font / Stream mode ========
fontSizeInput.addEventListener("input", () => {
  passageEl.style.fontSize = `${fontSizeInput.value}px`;
  resizeCanvasToContent();
});
toggleThemeBtn.addEventListener("click", toggleTheme);
function toggleTheme() {
  document.body.classList.toggle("theme-light");
}
streamModeBtn.addEventListener("click", () => {
  document.body.classList.toggle("stream-mode");
  resizeCanvasToContent();
});

// ======== Save / Load annotations (localStorage) ========
const STORAGE_KEY = "bibleMarkupPaths";

saveBtn.addEventListener("click", () => {
  const payload = {
    version: 1,
    query: currentQuery,
    paths: state.paths
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  pulse(saveBtn);
});
loadBtn.addEventListener("click", () => {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return;
  try {
    const payload = JSON.parse(raw);
    state.paths = payload.paths || [];
    state.redoStack = [];
    redrawAll();
    if (payload.query && payload.query !== currentQuery) {
      queryInput.value = payload.query;
      fetchPassage(payload.query);
    }
  } catch {}
});

// ======== Export annotated image ========
exportBtn.addEventListener("click", async () => {
  // Compose: render base page + overlay into a single canvas
  const rect = overlay.getBoundingClientRect();
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  const out = document.createElement("canvas");
  out.width = Math.floor(rect.width * dpr);
  out.height = Math.floor(rect.height * dpr);
  const octx = out.getContext("2d");
  octx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // Background snapshot
  // Use HTML to canvas: for simplicity, we draw a white bg and add text as plain text
  // For higher fidelity consider html2canvas (adds a dependency). Here we keep it dependency-free:
  octx.fillStyle = getComputedStyle(document.body).getPropertyValue("--paper") || "#fff";
  octx.fillRect(0, 0, out.width, out.height);

  // Draw the plain text (quick and simple). This won't preserve superscripts exactly.
  const text = passageEl.innerText;
  octx.fillStyle = getComputedStyle(document.body).color || "#000";
  const fontPx = parseInt(getComputedStyle(passageEl).fontSize, 10) || 28;
  octx.font = `${fontPx}px ${getComputedStyle(document.body).fontFamily}`;
  const lineHeight = fontPx * 1.6;
  const words = text.split(/\s+/);
  const maxWidth = rect.width - 40;
  let x = 20, y = 40;

  for (const w of words) {
    const m = octx.measureText(w + " ");
    if (x + m.width > maxWidth) { x = 20; y += lineHeight; }
    octx.fillText(w + " ", x, y);
    x += m.width;
  }

  // Draw overlay paths
  octx.drawImage(overlay, 0, 0);

  const url = out.toDataURL("image/png");
  const a = document.createElement("a");
  a.href = url;
  a.download = (passageRefEl.textContent || "passage") + ".png";
  a.click();
});

// ======== Fetch passage (via Electron IPC) ========
let currentQuery = "";

async function fetchPassage(q) {
  currentQuery = q;
  passageEl.innerHTML = `<div style="color:#888">Loading…</div>`;
  try {
    // Call the IPC bridge instead of hitting /api/passage
    const result = await window.esv.getPassage(q);

    if (!result.success) {
      throw new Error(result.error || "Request failed");
    }

    const data = result.data;
    const passageText = (data.passages && data.passages[0]) || "No results.";

    // ESV API returns text with \n; convert it into paragraphs
    const html = passageText
      .trim()
      .split("\n")
      .map(line => `<p>${escapeHtml(line)}</p>`)
      .join("");

    passageEl.innerHTML = html;
    passageRefEl.textContent = data.query || q;

    setTimeout(resizeCanvasToContent, 20);

    // Clear drawings on new query, comment out if you want to keep:
    state.paths = [];
    state.redoStack = [];
    redrawAll();
  } catch (e) {
    passageEl.innerHTML = `<div style="color:#d66">Error: ${escapeHtml(e.message)}</div>`;
  }
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, c =>
    ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;",
    }[c])
  );
}


// Handle search UI
form.addEventListener("submit", (e) => {
  e.preventDefault();
  const q = (queryInput.value || "").trim();
  if (!q) return;
  fetchPassage(q);
});

// Initial load
document.addEventListener("DOMContentLoaded", () => {
  setTool("highlighter");
  fetchPassage("John 3:16-21");
  resizeCanvasToContent();
});

// Little pulse feedback
function pulse(el){
  el.animate([{ transform:"scale(1)" },{ transform:"scale(1.06)" },{ transform:"scale(1)" }], { duration: 250 });
}
