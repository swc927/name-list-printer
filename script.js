const pasteBox = document.getElementById("pasteBox");
const preview = document.getElementById("preview");
const statusEl = document.getElementById("status");

let rows = [];

function normaliseText(value) {
  return String(value || "").replaceAll("\u00a0", " ").trim();
}

function colourLooksHighlighted(styleText) {
  const style = String(styleText || "").toLowerCase();
  return style.includes("background") && (
    style.includes("yellow") ||
    style.includes("#ffff00") ||
    style.includes("#fff200") ||
    style.includes("rgb(255, 255, 0)") ||
    style.includes("rgb(255,255,0)")
  );
}

function elementIsHighlighted(element) {
  if (!element || element.nodeType !== 1) return false;
  if (colourLooksHighlighted(element.getAttribute("style"))) return true;
  const bgcolor = String(element.getAttribute("bgcolor") || "").toLowerCase();
  return ["yellow", "#ffff00", "#fff200", "ffff00"].includes(bgcolor);
}

function rowHasExcelHighlight(tr) {
  if (elementIsHighlighted(tr)) return true;
  return Array.from(tr.querySelectorAll("td, th, span, font, div")).some(elementIsHighlighted);
}

function isDeceasedEntry(name) {
  const nameRaw = String(name || "").trim().toLowerCase();

  return (
    nameRaw.startsWith("故") ||
    nameRaw.startsWith("已故") ||
    nameRaw.startsWith("仙逝") ||
    nameRaw.startsWith("往生") ||
    nameRaw.includes("众生") ||
    nameRaw.includes("眾生") ||
    nameRaw.includes("歷代") ||
    nameRaw.includes("历代") ||
    nameRaw.includes("祖宗") ||
    nameRaw.includes("祖先") ||
    nameRaw.includes("冤亲债主") ||
    nameRaw.includes("冤親債主") ||
    nameRaw.includes("sentient beings") ||
    nameRaw.includes("all sentient beings") ||
    nameRaw.includes("karmic creditors")
  );
}

function prepareRow(no, name, excelHighlighted = false) {
  const exactNo = String(no || "").trim();
  const exactName = String(name || "").trim();
  const deceased = isDeceasedEntry(exactName);

  return {
    no: exactNo,
    name: exactName,
    deceased,
    highlight: excelHighlighted || deceased
  };
}

function parseHtmlTable(html) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const trs = Array.from(doc.querySelectorAll("tr"));
  if (!trs.length) return [];

  return trs.map(tr => {
    const cells = Array.from(tr.querySelectorAll("td, th")).map(td => normaliseText(td.textContent));
    const useful = cells.filter(Boolean);
    if (!useful.length) return null;

    let no = useful[0] || "";
    let name = useful.slice(1).join(" ");

    if (!name) {
      const match = useful[0].match(/^(\S+)\s+(.+)$/);
      if (match) {
        no = match[1];
        name = match[2];
      }
    }

    return prepareRow(no, name, rowHasExcelHighlight(tr));
  }).filter(Boolean);
}

function parsePlainText(text) {
  return String(text || "")
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean)
    .map(line => {
      const parts = line.split(/\t+/).map(normaliseText).filter(Boolean);

      if (parts.length >= 2) {
        return prepareRow(parts[0], parts.slice(1).join("\t"), false);
      }

      const match = line.match(/^(\S+)\s+(.+)$/);
      return match
        ? prepareRow(match[1], match[2], false)
        : prepareRow("", line, false);
    });
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

pasteBox.addEventListener("paste", event => {
  event.preventDefault();

  const html = event.clipboardData.getData("text/html");
  const text = event.clipboardData.getData("text/plain");

  rows = html ? parseHtmlTable(html) : parsePlainText(text);

  pasteBox.innerHTML = rows.map(row => {
    const style = row.highlight ? " style='background:#fff200;color:#d71920;font-weight:800;'" : "";
    return `<div${style}>${escapeHtml(row.no)}\t${escapeHtml(row.name)}</div>`;
  }).join("");

  updateStatus();
  buildPreview();
});

function readRowsFromPasteBoxIfNeeded() {
  if (rows.length) return;
  rows = parsePlainText(pasteBox.innerText);
}

function getRowsPerColumn() {
  const paperMode = document.getElementById("paperSelect").value;
  const rowHeight = Number(document.getElementById("rowHeightInput").value) || 5.1;

  const paperHeight = paperMode === "A3P" ? 420 : 297;
  const paperPaddingTopAndBottom = 16;
  const browserPrintReserve = 18;
  const usableHeight = paperHeight - paperPaddingTopAndBottom - browserPrintReserve;

  const safeRows = Math.floor(usableHeight / rowHeight);

  return Math.max(1, safeRows);
}

function splitIntoPages(items, columns, rowsPerColumn) {
  const rowsPerPage = columns * rowsPerColumn;
  const pages = [];

  for (let pageStart = 0; pageStart < items.length; pageStart += rowsPerPage) {
    const pageRows = items.slice(pageStart, pageStart + rowsPerPage);
    const pageColumns = [];

    for (let col = 0; col < columns; col++) {
      const start = col * rowsPerColumn;
      const end = start + rowsPerColumn;
      pageColumns.push(pageRows.slice(start, end));
    }

    pages.push(pageColumns);
  }

  return pages;
}

function buildPreview() {
  readRowsFromPasteBoxIfNeeded();
  applySettings();

  if (!rows.length) {
    preview.className = "emptyHint";
    preview.textContent = "Paste your Excel list, then click Build Preview.";
    updateStatus();
    return;
  }

  const columns = Number(document.getElementById("columnsInput").value) || 4;
  const rowsPerColumn = getRowsPerColumn();
  const pages = splitIntoPages(rows, columns, rowsPerColumn);

  preview.className = "";
  preview.innerHTML = "";

  pages.forEach(pageColumns => {
    const paper = document.createElement("div");
    paper.className = "paper";

    const grid = document.createElement("div");
    grid.className = "grid";
    grid.style.gridTemplateColumns = `repeat(${columns}, 1fr)`;

    pageColumns.forEach(columnRows => {
      const table = document.createElement("table");
      table.className = "nameTable";
      const tbody = document.createElement("tbody");

      columnRows.forEach(row => {
        const tr = document.createElement("tr");
        if (row.highlight) tr.classList.add("highlight");

        const tdNo = document.createElement("td");
        tdNo.className = "num";
        tdNo.textContent = row.no;

        const tdName = document.createElement("td");
        tdName.textContent = row.name;

        tr.append(tdNo, tdName);
        tbody.appendChild(tr);
      });

      table.appendChild(tbody);
      grid.appendChild(table);
    });

    paper.appendChild(grid);
    preview.appendChild(paper);
  });

  updateStatus(rowsPerColumn, pages.length);
}

function applySettings() {
  const fontSize = Number(document.getElementById("fontInput").value) || 8;
  const rowHeight = Number(document.getElementById("rowHeightInput").value) || 5.1;
  const paperMode = document.getElementById("paperSelect").value;

  document.documentElement.style.setProperty("--print-font-size", `${fontSize}pt`);
  document.documentElement.style.setProperty("--row-height", `${rowHeight}mm`);

  if (paperMode === "A3P") {
    document.documentElement.style.setProperty("--paper-width", "297mm");
    document.documentElement.style.setProperty("--paper-height", "420mm");
  } else {
    document.documentElement.style.setProperty("--paper-width", "420mm");
    document.documentElement.style.setProperty("--paper-height", "297mm");
  }
}

function autoFit() {
  readRowsFromPasteBoxIfNeeded();

  const count = rows.length;
  if (!count) return;

  let columns = 4;
  let font = 8;
  let rowHeight = 5.1;

  if (count > 900) columns = 6;
  else if (count > 650) columns = 5;
  else if (count > 380) columns = 4;
  else columns = 3;

  if (count > 1100) {
    font = 6.2;
    rowHeight = 3.8;
  } else if (count > 900) {
    font = 6.8;
    rowHeight = 4.2;
  } else if (count > 650) {
    font = 7.2;
    rowHeight = 4.6;
  }

  document.getElementById("columnsInput").value = columns;
  document.getElementById("fontInput").value = font;
  document.getElementById("rowHeightInput").value = rowHeight;

  buildPreview();
}

function updateStatus(rowsPerColumn = getRowsPerColumn(), pageCount = 0) {
  const highlighted = rows.filter(row => row.highlight).length;
  const deceased = rows.filter(row => row.deceased).length;
  const columns = Number(document.getElementById("columnsInput").value) || 4;
  const rowsPerPage = rowsPerColumn * columns;

  statusEl.textContent = `${rows.length} rows loaded. ${highlighted} highlighted rows detected. ${deceased} deceased or special dedication rows auto highlighted. ${rowsPerColumn} rows per column, ${rowsPerPage} rows per page, ${pageCount || Math.ceil(rows.length / rowsPerPage)} page(s).`;
}

document.getElementById("buildBtn").addEventListener("click", buildPreview);
document.getElementById("fitBtn").addEventListener("click", autoFit);

document.getElementById("printBtn").addEventListener("click", () => {
  buildPreview();
  window.print();
});

document.getElementById("clearBtn").addEventListener("click", () => {
  rows = [];
  pasteBox.innerHTML = "";
  buildPreview();
});

document.getElementById("sampleBtn").addEventListener("click", () => {
  rows = [];

  for (let i = 1; i <= 460; i++) {
    const no = "M" + String(i).padStart(4, "0");
    const name = i % 30 === 0 ? `故 Sample Name ${i}` : `Sample Name ${i}`;
    rows.push(prepareRow(no, name));
  }

  pasteBox.innerHTML = rows.map(row => {
    const style = row.highlight ? " style='background:#fff200;color:#d71920;font-weight:800;'" : "";
    return `<div${style}>${escapeHtml(row.no)}\t${escapeHtml(row.name)}</div>`;
  }).join("");

  buildPreview();
});

["columnsInput", "fontInput", "rowHeightInput", "paperSelect"].forEach(id => {
  document.getElementById(id).addEventListener("input", buildPreview);
});

// Large print
;(() => {
  const field = id => document.getElementById(id);
  const control = field('toolExtra');
  control.addEventListener('click', () => {
    const values = {"columnsInput": 3, "fontInput": 11, "rowHeightInput": 7};
    for (const [key, value] of Object.entries(values)) {
      const input = field(key);
      input.value = value;
      input.dispatchEvent(new Event('input', {bubbles: true}));
      input.dispatchEvent(new Event('change', {bubbles: true}));
    }
  });
})();
