// ============================================================
// TW-CMS Shared Google Docs JSON → HTML Renderer
// Used by both the Author Workspace preview and the Knowledge Portal.
// ============================================================

/**
 * Renders a Google Docs JSON document into sanitized HTML.
 * @param {object} docJson - Native Google Docs REST API document object.
 * @returns {string} Safe HTML string.
 */
function renderGoogleDocToHtml(docJson) {
  const body          = docJson.body?.content || [];
  const lists         = docJson.lists         || {};
  const inlineObjects = docJson.inlineObjects  || {};

  let html = '';

  // --- Unique heading slug tracker (per render call) ---
  const slugCount = {};

  function uniqueSlug(text) {
    const base = text.toLowerCase().trim().replace(/[^\w\s-]/g, '').replace(/[\s_-]+/g, '-') || 'heading';
    if (!slugCount[base]) {
      slugCount[base] = 1;
      return base;
    }
    slugCount[base]++;
    return `${base}-${slugCount[base]}`;
  }

  // --- Safe URL validator (blocks javascript: and other unsafe protocols) ---
  function isSafeUrl(url) {
    return /^https?:\/\//i.test(String(url || ''));
  }

  // --- Render a single text run with inline formatting ---
  function renderTextRun(tr) {
    let text = escapeHtml(tr.content || '');
    const s = tr.textStyle || {};
    if (s.bold)      text = `<strong>${text}</strong>`;
    if (s.italic)    text = `<em>${text}</em>`;
    if (s.underline) text = `<u>${text}</u>`;
    if (s.link?.url && isSafeUrl(s.link.url)) {
      text = `<a href="${escapeHtml(s.link.url)}" target="_blank" rel="noopener noreferrer">${text}</a>`;
    }
    return text;
  }

  // --- Render a paragraph element into an HTML block ---
  function renderPara(p) {
    const headingMap = {
      HEADING_1: 'h1', HEADING_2: 'h2', HEADING_3: 'h3',
      HEADING_4: 'h4', HEADING_5: 'h5', HEADING_6: 'h6'
    };
    let inner = '';
    let plain = '';

    (p.elements || []).forEach(el => {
      if (el.textRun) {
        inner += renderTextRun(el.textRun);
        plain += el.textRun.content || '';
      } else if (el.inlineObjectElement) {
        const obj = inlineObjects[el.inlineObjectElement.inlineObjectId]
          ?.inlineObjectProperties?.embeddedObject;
        const uri = obj?.imageProperties?.contentUri;
        const alt = obj?.description || obj?.title || 'Document image';
        if (uri) inner += `<img src="${escapeHtml(uri)}" alt="${escapeHtml(alt)}" loading="lazy" />`;
      }
    });

    if (!inner.trim()) return '';

    const tag = headingMap[p.paragraphStyle?.namedStyleType];
    if (tag) {
      const id = uniqueSlug(plain.trim());
      return `<${tag} id="${id}">${inner}</${tag}>`;
    }
    return `<p>${inner}</p>`;
  }

  // --- Semantic nested list builder ---
  // Tracks an open list stack: [{ tag, level }]
  const listStack = [];

  function closeListsDownTo(targetLevel) {
    while (listStack.length > 0 && listStack[listStack.length - 1].level > targetLevel) {
      html += `</${listStack.pop().tag}>`;
    }
  }

  function closeAllLists() {
    while (listStack.length > 0) {
      html += `</${listStack.pop().tag}>`;
    }
  }

  function openListTo(level, tag) {
    // Close deeper levels first
    closeListsDownTo(level - 1);
    // If top of stack is same level but different tag, close it
    if (listStack.length > 0 && listStack[listStack.length - 1].level === level && listStack[listStack.length - 1].tag !== tag) {
      html += `</${listStack.pop().tag}>`;
    }
    // Open new levels up to target
    while (listStack.length < level + 1) {
      html += `<${tag}>`;
      listStack.push({ tag, level: listStack.length });
    }
  }

  // --- Render a table with rowSpan / colSpan support ---
  function renderTable(table) {
    const rows = table.tableRows || [];
    let tableHtml = '<table>';
    rows.forEach((row, rIdx) => {
      tableHtml += '<tr>';
      (row.tableCells || []).forEach(cell => {
        const tag = rIdx === 0 ? 'th' : 'td';
        const cs = cell.tableCellStyle || {};
        const rowSpan = cs.rowSpan > 1 ? ` rowspan="${cs.rowSpan}"` : '';
        const colSpan = cs.columnSpan > 1 ? ` colspan="${cs.columnSpan}"` : '';
        const cellContent = (cell.content || [])
          .map(b => b.paragraph ? renderPara(b.paragraph) : '')
          .join('');
        tableHtml += `<${tag}${rowSpan}${colSpan}>${cellContent}</${tag}>`;
      });
      tableHtml += '</tr>';
    });
    tableHtml += '</table>';
    return tableHtml;
  }

  // --- Main body traversal ---
  body.forEach(el => {
    if (el.paragraph) {
      const bullet = el.paragraph.bullet;
      if (bullet) {
        const level   = bullet.nestingLevel || 0;
        const glyph   = lists[bullet.listId]?.listProperties?.nestingLevels?.[level]?.glyphType;
        const listTag = (glyph && glyph !== 'GLYPH_TYPE_UNSPECIFIED') ? 'ol' : 'ul';
        openListTo(level, listTag);
        const liText = renderPara(el.paragraph).replace(/^<p>|<\/p>$/g, '');
        html += `<li>${liText}</li>`;
      } else {
        closeAllLists();
        html += renderPara(el.paragraph);
      }
    } else if (el.table) {
      closeAllLists();
      html += renderTable(el.table);
    }
  });

  closeAllLists();

  return html || '<p style="color:var(--muted);">This document has no body text yet.</p>';
}
