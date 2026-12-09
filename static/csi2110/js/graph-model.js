(function (root) {
  'use strict';

  const NS = (root.AlgoStudio = root.AlgoStudio || {});
  const Core = NS.Core || (typeof require !== 'undefined' ? require('./core.js') : null);

  function edgeKey(u, v, directed) {
    if (directed) return `${u}->${v}`;
    return u < v ? `${u}--${v}` : `${v}--${u}`;
  }

  function cloneGraph(g) {
    return {
      directed: !!g.directed,
      nodes: g.nodes.map((n) => ({ ...n })),
      edges: g.edges.map((e) => ({ ...e })),
    };
  }

  function buildPreset(directed, nodeDefs, edgeDefs) {
    const nodes = nodeDefs.map(([id, x, y]) => ({ id, x, y }));
    const edges = edgeDefs.map(([u, v, w]) => ({
      id: edgeKey(u, v, directed),
      u,
      v,
      w,
    }));
    return { directed, nodes, edges };
  }

  const PRESETS = {
    problem72: {
      name: 'Problem 7.2 (A–G)',
      description: 'Undirected weighted graph for DFS, BFS, Dijkstra, Kruskal, and Prim.',
      defaultStart: 'A',
      build: () =>
        buildPreset(
          false,
          [
            ['A', 70, 240],
            ['B', 240, 48],
            ['C', 240, 240],
            ['F', 240, 432],
            ['D', 430, 192],
            ['E', 430, 288],
            ['G', 650, 240],
          ],
          [
            ['A', 'B', 14],
            ['A', 'C', 4],
            ['A', 'F', 6],
            ['B', 'C', 9],
            ['B', 'D', 2],
            ['B', 'G', 13],
            ['C', 'E', 5],
            ['D', 'E', 3],
            ['D', 'G', 7],
            ['E', 'F', 1],
            ['F', 'G', 12],
          ]
        ),
    },
    problem73: {
      name: 'Problem 7.3 (S–T)',
      description: 'Directed graph with B → A (−3) showing how a negative weight breaks Dijkstra.',
      defaultStart: 'S',
      build: () =>
        buildPreset(
          true,
          [
            ['S', 110, 220],
            ['A', 340, 110],
            ['B', 340, 330],
            ['T', 570, 220],
          ],
          [
            ['S', 'A', 4],
            ['S', 'B', 5],
            ['B', 'A', -3],
            ['A', 'T', 2],
          ]
        ),
    },
  };

  function nextVertexId(g) {
    const used = new Set(g.nodes.map((n) => n.id));
    for (let c = 65; c <= 90; c++) {
      const ch = String.fromCharCode(c);
      if (!used.has(ch)) return ch;
    }
    let k = 1;
    while (used.has('V' + k)) k++;
    return 'V' + k;
  }

  function addNode(g, x, y, customId = null) {
    const id = customId && !g.nodes.some((n) => n.id === customId) ? customId : nextVertexId(g);
    const node = { id, x: Math.round(x), y: Math.round(y) };
    g.nodes.push(node);
    return node;
  }

  function removeNode(g, id) {
    g.nodes = g.nodes.filter((n) => n.id !== id);
    g.edges = g.edges.filter((e) => e.u !== id && e.v !== id);
  }

  function findEdge(g, u, v) {
    if (g.directed) {
      return g.edges.find((e) => e.u === u && e.v === v) || null;
    }
    return g.edges.find((e) => (e.u === u && e.v === v) || (e.u === v && e.v === u)) || null;
  }

  function setEdge(g, u, v, w = 1) {
    if (u === v) return null;
    if (!g.nodes.some((n) => n.id === u) || !g.nodes.some((n) => n.id === v)) return null;
    const weight = Number.isFinite(Number(w)) ? Number(w) : 1;
    const existing = findEdge(g, u, v);
    if (existing) {
      existing.w = weight;
      return existing;
    }
    const e = { id: edgeKey(u, v, g.directed), u, v, w: weight };
    g.edges.push(e);
    return e;
  }

  function removeEdge(g, u, v) {
    if (g.directed) {
      g.edges = g.edges.filter((e) => !(e.u === u && e.v === v));
    } else {
      g.edges = g.edges.filter((e) => !((e.u === u && e.v === v) || (e.u === v && e.v === u)));
    }
  }

  function setDirected(g, directed) {
    if (g.directed === !!directed) return;
    g.directed = !!directed;
    if (!g.directed) {
      // Deduplicate reciprocal directed edges when switching to undirected
      const seen = new Set();
      const dedup = [];
      g.edges.forEach((e) => {
        const k = edgeKey(e.u, e.v, false);
        if (!seen.has(k)) {
          seen.add(k);
          dedup.push({ id: k, u: e.u < e.v ? e.u : e.v, v: e.u < e.v ? e.v : e.u, w: e.w });
        }
      });
      g.edges = dedup;
    } else {
      g.edges = g.edges.map((e) => ({ ...e, id: edgeKey(e.u, e.v, true) }));
    }
  }

  function getSortedIds(g) {
    return g.nodes.map((n) => n.id).sort((a, b) => a.localeCompare(b));
  }

  function getAdjacencyList(g) {
    const ids = getSortedIds(g);
    const adj = new Map();
    ids.forEach((id) => adj.set(id, []));
    g.edges.forEach((e) => {
      if (adj.has(e.u)) {
        adj.get(e.u).push({ to: e.v, w: e.w, edgeId: e.id });
      }
      if (!g.directed && adj.has(e.v)) {
        adj.get(e.v).push({ to: e.u, w: e.w, edgeId: e.id });
      }
    });
    adj.forEach((list) => list.sort((a, b) => a.to.localeCompare(b.to)));
    return adj;
  }

  function getAdjacencyMatrix(g) {
    const ids = getSortedIds(g);
    const idxOf = new Map(ids.map((id, i) => [id, i]));
    const n = ids.length;
    const matrix = Array.from({ length: n }, () => Array(n).fill(null));
    g.edges.forEach((e) => {
      const i = idxOf.get(e.u);
      const j = idxOf.get(e.v);
      if (i === undefined || j === undefined) return;
      matrix[i][j] = e.w;
      if (!g.directed) matrix[j][i] = e.w;
    });
    return { ids, matrix };
  }

  function getStats(g) {
    const n = g.nodes.length;
    const m = g.edges.length;
    const adj = getAdjacencyList(g);
    let degreeSum = 0;
    adj.forEach((list) => (degreeSum += list.length));
    const maxEdges = g.directed ? n * (n - 1) : (n * (n - 1)) / 2;
    const density = maxEdges > 0 ? m / maxEdges : 0;
    return { n, m, degreeSum, maxEdges, density };
  }

  function computeGraphBounds(g) {
    if (!g.nodes.length) return { x: 0, y: 0, w: 720, h: 440 };
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    g.nodes.forEach((n) => {
      if (n.x < minX) minX = n.x;
      if (n.x > maxX) maxX = n.x;
      if (n.y < minY) minY = n.y;
      if (n.y > maxY) maxY = n.y;
    });
    const pad = 82;
    return {
      x: minX - pad,
      y: minY - pad,
      w: Math.max(520, maxX - minX + pad * 2),
      h: Math.max(360, maxY - minY + pad * 2),
    };
  }

  function layoutCircle(g, cx = 360, cy = 230) {
    const n = g.nodes.length;
    if (n === 0) return;
    if (n === 1) {
      g.nodes[0].x = cx;
      g.nodes[0].y = cy;
      return;
    }
    if (n === 2) {
      g.nodes[0].x = cx - 140;
      g.nodes[0].y = cy;
      g.nodes[1].x = cx + 140;
      g.nodes[1].y = cy;
      return;
    }
    const radius = Math.max(130, Math.min(240, n * 30));
    g.nodes.forEach((nd, i) => {
      const ang = -Math.PI / 2 + (2 * Math.PI * i) / n;
      nd.x = Math.round(cx + radius * Math.cos(ang));
      nd.y = Math.round(cy + radius * Math.sin(ang));
    });
  }

  function placeNewNodePosition(placedNodes) {
    if (!placedNodes.length) return { x: 360, y: 230 };
    let cx = 0;
    let cy = 0;
    placedNodes.forEach((n) => {
      cx += n.x;
      cy += n.y;
    });
    cx /= placedNodes.length;
    cy /= placedNodes.length;
    let maxR = 110;
    placedNodes.forEach((n) => {
      const d = Math.hypot(n.x - cx, n.y - cy);
      if (d > maxR) maxR = d;
    });
    const r = Math.max(130, Math.min(260, maxR + 55));
    let best = { x: Math.round(cx + r), y: Math.round(cy) };
    let bestMinD = -1;
    for (let i = 0; i < 24; i++) {
      const ang = -Math.PI / 2 + (2 * Math.PI * i) / 24;
      const x = Math.round(cx + r * Math.cos(ang));
      const y = Math.round(cy + r * Math.sin(ang));
      let minD = Infinity;
      placedNodes.forEach((n) => {
        const d = Math.hypot(x - n.x, y - n.y);
        if (d < minD) minD = d;
      });
      if (minD > bestMinD) {
        bestMinD = minD;
        best = { x, y };
      }
    }
    return best;
  }

  function serializeEdgeList(g) {
    const lines = [];
    const touched = new Set();
    g.edges.forEach((e) => {
      touched.add(e.u);
      touched.add(e.v);
      lines.push(`${e.u} ${e.v} ${e.w}`);
    });
    g.nodes.forEach((n) => {
      if (!touched.has(n.id)) lines.push(n.id);
    });
    return lines.join('\n');
  }

  function parseEdgeList(text, existingGraph) {
    const directed = !!(existingGraph && existingGraph.directed);
    const oldPos = new Map((existingGraph?.nodes || []).map((n) => [n.id, { x: n.x, y: n.y }]));
    const rawLines = String(text || '').split(/\r?\n/);

    const nodeOrder = [];
    const nodeSet = new Set();
    const edgeDefs = [];

    const ensureNode = (id) => {
      if (!nodeSet.has(id)) {
        nodeSet.add(id);
        nodeOrder.push(id);
      }
    };

    for (let i = 0; i < rawLines.length; i++) {
      const cleaned = rawLines[i].replace(/(#|\/\/).*$/, '').trim();
      if (!cleaned) continue;
      // Accept spaces, commas, colons, semicolons, and arrows (-->, ->, <->, --, —) without breaking negative numbers like -3
      const norm = cleaned.replace(/<->|-->|->|--|—|[,;:]+/g, ' ').trim();
      if (!norm) continue;
      const parts = norm.split(/\s+/);
      if (parts.length === 1) {
        ensureNode(parts[0]);
      } else if (parts.length === 2 || parts.length === 3) {
        const u = parts[0];
        const v = parts[1];
        if (u === v) {
          return { error: `Line ${i + 1}: self-loop on "${u}" is not supported.` };
        }
        let w = 1;
        if (parts.length === 3) {
          w = Number(parts[2]);
          if (!Number.isFinite(w)) {
            return { error: `Line ${i + 1}: invalid weight "${parts[2]}".` };
          }
        }
        ensureNode(u);
        ensureNode(v);
        edgeDefs.push([u, v, w]);
      } else {
        return { error: `Line ${i + 1}: expected "u v [weight]".` };
      }
    }

    const reusedCount = nodeOrder.filter((id) => oldPos.has(id)).length;
    const nextGraph = { directed, nodes: [], edges: [] };

    if (reusedCount === 0) {
      nodeOrder.forEach((id) => nextGraph.nodes.push({ id, x: 0, y: 0 }));
      layoutCircle(nextGraph);
    } else {
      nodeOrder.forEach((id) => {
        if (oldPos.has(id)) {
          const p = oldPos.get(id);
          nextGraph.nodes.push({ id, x: p.x, y: p.y });
        }
      });
      nodeOrder.forEach((id) => {
        if (!oldPos.has(id)) {
          const p = placeNewNodePosition(nextGraph.nodes);
          nextGraph.nodes.push({ id, x: p.x, y: p.y });
        }
      });
    }

    edgeDefs.forEach(([u, v, w]) => setEdge(nextGraph, u, v, w));
    return { graph: nextGraph, relayout: reusedCount === 0, error: null };
  }

  /**
   * Build interactive Adjacency List HTML
   */
  function renderAdjListHtml(g, hi = {}) {
    const adj = getAdjacencyList(g);
    const ids = getSortedIds(g);
    if (!ids.length) {
      return '<div style="color:var(--ink-muted);font-size:12px;">No vertices</div>';
    }
    const activeNode = hi.activeNode || null;
    const activeEdge = hi.activeEdge || null;
    const edgeClassMap = hi.edgeClass || {};

    const rows = ids
      .map((u) => {
        const list = adj.get(u) || [];
        const isRowHi = activeNode === u;
        const chips = list.length
          ? list
              .map((item) => {
                const ek = edgeKey(u, item.to, g.directed);
                let cls = 'adj-item';
                if (activeEdge === ek) cls += ' hi';
                else if (edgeClassMap[ek] === 'D' || edgeClassMap[ek] === 'MST' || edgeClassMap[ek] === 'SPT') cls += ' d';
                else if (edgeClassMap[ek] === 'B' || edgeClassMap[ek] === 'C') cls += ' bc';
                else if (edgeClassMap[ek] === 'cut') cls += ' cut';
                return `<span class="${cls}" data-edge-u="${Core.escapeHtml(u)}" data-edge-v="${Core.escapeHtml(item.to)}" data-edge-id="${Core.escapeHtml(ek)}">${Core.escapeHtml(
                  item.to
                )}<span class="adj-w">:${item.w}</span></span>`;
              })
              .join('')
          : '<span style="color:var(--ink-muted);">∅</span>';

        return `<div class="adj-row${isRowHi ? ' hi' : ''}" data-node-id="${Core.escapeHtml(u)}">
          <span class="adj-v">${Core.escapeHtml(u)}</span>
          ${chips}
        </div>`;
      })
      .join('');

    return `<div class="adj-list">${rows}</div>`;
  }

  function renderAdjMatrixHtml(g, hi = {}, editable = false) {
    const { ids, matrix } = getAdjacencyMatrix(g);
    if (!ids.length) {
      return '<div style="color:var(--ink-muted);font-size:12px;">No vertices</div>';
    }
    const activeNode = hi.activeNode || null;
    const activeEdge = hi.activeEdge || null;
    const invalidEdge = hi.invalidEdge || null;

    let html = '<table class="tbl adj-matrix"><thead><tr><th></th>';
    ids.forEach((id) => {
      html += `<th class="${activeNode === id ? 'hi' : ''}" data-node-id="${Core.escapeHtml(id)}">${Core.escapeHtml(id)}</th>`;
    });
    html += '</tr></thead><tbody>';

    ids.forEach((u, i) => {
      html += `<tr><th class="${activeNode === u ? 'hi' : ''}" data-node-id="${Core.escapeHtml(u)}">${Core.escapeHtml(u)}</th>`;
      ids.forEach((v, j) => {
        const w = matrix[i][j];
        const ek = edgeKey(u, v, g.directed);
        const isDiag = i === j;
        let cls = [];
        if (isDiag) cls.push('diag');
        else if (w !== null) cls.push('has');
        if (activeNode === u || activeNode === v) cls.push('hi-row');
        if (!isDiag && activeEdge === ek) cls.push('hi-cell');
        if (!isDiag && invalidEdge === ek) cls.push('hi-invalid');

        const title = isDiag
          ? ''
          : editable
          ? w !== null
            ? `Click to edit (${u}, ${v})`
            : `Click to add (${u}, ${v})`
          : '';

        html += `<td class="${cls.join(' ')}" data-mat-u="${Core.escapeHtml(u)}" data-mat-v="${Core.escapeHtml(v)}" data-edge-id="${Core.escapeHtml(ek)}" title="${title}">${
          isDiag ? '·' : w !== null ? w : '0'
        }</td>`;
      });
      html += '</tr>';
    });

    html += '</tbody></table>';
    return html;
  }

  NS.GraphModel = {
    PRESETS,
    edgeKey,
    cloneGraph,
    addNode,
    removeNode,
    findEdge,
    setEdge,
    removeEdge,
    setDirected,
    getSortedIds,
    getAdjacencyList,
    getAdjacencyMatrix,
    getStats,
    computeGraphBounds,
    layoutCircle,
    serializeEdgeList,
    parseEdgeList,
    renderAdjListHtml,
    renderAdjMatrixHtml,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = NS.GraphModel;
  }
})(typeof window !== 'undefined' ? window : globalThis);
