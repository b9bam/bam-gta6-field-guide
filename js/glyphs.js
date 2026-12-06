/* Xbox glyphs. Each glyph is aria-hidden. The group label is the text equivalent. */

const FULL = {
  A: "A button",
  B: "B button",
  X: "X button",
  Y: "Y button",
  LB: "left bumper",
  RB: "right bumper",
  LT: "left trigger",
  RT: "right trigger",
  LS: "left stick",
  RS: "right stick",
  LS_CLICK: "click left stick",
  RS_CLICK: "click right stick",
  DPAD_UP: "D-pad up",
  DPAD_DOWN: "D-pad down",
  DPAD_LEFT: "D-pad left",
  DPAD_RIGHT: "D-pad right",
  VIEW: "View button",
  MENU: "Menu button"
};

const SHORT = {
  DPAD_UP: "up",
  DPAD_DOWN: "down",
  DPAD_LEFT: "left",
  DPAD_RIGHT: "right"
};

function joinButtons(buttons, map) {
  const words = buttons.map((token) => map[token] || FULL[token] || token);
  if (words.length === 1) return words[0];
  if (words.length === 2) return `${words[0]} and ${words[1]}`;
  return `${words.slice(0, -1).join(", ")}, and ${words[words.length - 1]}`;
}

export function describeInput(steps) {
  if (!Array.isArray(steps) || !steps.length) return "";
  const parts = steps.map((step) => {
    const buttons = step.buttons || [];
    if (step.mode === "hold") return `hold ${joinButtons(buttons, FULL)}`;
    if (step.mode === "click") return joinButtons(buttons, FULL);
    return `press ${joinButtons(buttons, { ...FULL, ...SHORT })}`;
  });
  return `Input: ${parts.join(", then ")}`;
}

function glyphInner(token) {
  if (token === "DPAD_UP") return `<span class="dpad-arrow" aria-hidden="true">▲</span>`;
  if (token === "DPAD_DOWN") return `<span class="dpad-arrow" aria-hidden="true">▼</span>`;
  if (token === "DPAD_LEFT") return `<span class="dpad-arrow" aria-hidden="true">◀</span>`;
  if (token === "DPAD_RIGHT") return `<span class="dpad-arrow" aria-hidden="true">▶</span>`;
  if (token === "LS" || token === "RS" || token === "LS_CLICK" || token === "RS_CLICK") {
    const dot = token.endsWith("CLICK") ? `<span class="stick-dot"></span>` : "";
    return `<span class="stick-cross" aria-hidden="true"></span>${dot}<span class="glyph-text">${token.replace("_CLICK", "")}</span>`;
  }
  if (token === "VIEW") return `<span class="glyph-icon" aria-hidden="true">▦</span>`;
  if (token === "MENU") return `<span class="glyph-icon" aria-hidden="true">≡</span>`;
  return `<span class="glyph-text">${token}</span>`;
}

function glyphClass(token) {
  if (token.startsWith("DPAD_")) return "glyph glyph-dpad";
  if (token === "LB" || token === "RB" || token === "LT" || token === "RT") return "glyph glyph-bumper";
  if (token === "LS" || token === "RS" || token === "LS_CLICK" || token === "RS_CLICK") return "glyph glyph-stick";
  if (token === "VIEW" || token === "MENU") return "glyph glyph-round";
  return `glyph glyph-face glyph-${token.toLowerCase()}`;
}

export function renderInput(steps, showNames) {
  if (!Array.isArray(steps) || !steps.length) return "";
  const label = describeInput(steps);
  const rows = steps.map((step) => {
    const mode = step.mode === "hold" ? `<span class="hold-word" aria-hidden="true">Hold</span>` : step.mode === "click" ? `<span class="hold-word" aria-hidden="true">Click</span>` : "";
    const glyphs = (step.buttons || []).map((token) => {
      const name = FULL[token] || token;
      const caption = showNames ? `<span class="glyph-name">${name}</span>` : "";
      return `<span class="glyph-wrap" aria-hidden="true"><span class="${glyphClass(token)}">${glyphInner(token)}</span>${caption}</span>`;
    }).join("");
    return `<span class="input-step">${mode}${glyphs}</span>`;
  }).join("");
  const safe = label.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  return `<div class="input-band" role="group" aria-label="${safe}">${rows}</div>`;
}

export function legacyToSteps(arrowString) {
  const map = { "↑": "DPAD_UP", "↓": "DPAD_DOWN", "←": "DPAD_LEFT", "→": "DPAD_RIGHT" };
  const buttons = String(arrowString || "").split("").map((ch) => map[ch]).filter(Boolean);
  if (!buttons.length) return [];
  return [{ mode: "press", buttons }];
}
