(function (root) {
  'use strict';

  const NS = (root.AlgoStudio = root.AlgoStudio || {});
  const Core = NS.Core || (typeof require !== 'undefined' ? require('./core.js') : null);
  const GM = NS.GraphModel || (typeof require !== 'undefined' ? require('./graph-model.js') : null);

  function snapshot(g, opts) {
    return {
      pill: opts.pill || 'Step',
      title: opts.title || '',
      caption: opts.caption || '',
      state: opts.state || 'transition',
      badgeText: opts.badgeText || (opts.state === 'valid' ? 'COMPLETE' : opts.state === 'invalid' ? 'VIOLATION / REJECTED' : 'EXPLORING'),
      data: {
        algo: opts.algo,
        directed: g.directed,
        nodeState: { ...(opts.nodeState || {}) }, // id -> 'idle' | 'active' | 'frontier' | 'settled' | 'invalid'
        nodeBadge: { ...(opts.nodeBadge || {}) }, // id -> string (e.g. 'L1', 'd=12', '#1')
        nodeRingColor: { ...(opts.nodeRingColor || {}) }, // optional custom component color for Kruskal
        edgeState: { ...(opts.edgeState || {}) }, // edgeKey -> 'idle' | 'probe' | 'discovery' | 'back' | 'cross' | 'mst' | 'cut' | 'tentative' | 'reject' | 'cycle' | 'invalid'
        edgeTag: { ...(opts.edgeTag || {}) }, // edgeKey -> 'D' | 'B' | 'C' | 'MST' | 'REJ'
        activeEdge: opts.activeEdge || null, // { from, to, key } for animated pulse
        activeNode: opts.activeNode || null,
        invalidEdge: opts.invalidEdge || null,
        aux: opts.aux || {}, // algorithm-specific inspector state (queue, stack, levels, table, pq, sortedEdges, components, etc.)
      },
    };
  }

  function makeUndirectedAdj(g) {
    const ids = GM.getSortedIds(g);
    const adj = new Map();
    ids.forEach((id) => adj.set(id, []));
    const seen = new Set();
    g.edges.forEach((e) => {
      const k = GM.edgeKey(e.u, e.v, false);
      if (seen.has(k)) return;
      seen.add(k);
      if (adj.has(e.u)) adj.get(e.u).push({ to: e.v, w: e.w, edgeId: e.id, undirKey: k });
      if (adj.has(e.v)) adj.get(e.v).push({ to: e.u, w: e.w, edgeId: e.id, undirKey: k });
    });
    adj.forEach((list) => list.sort((a, b) => a.to.localeCompare(b.to)));
    return adj;
  }

  // =========================================================================
  // 1. Breadth-First Search (BFS)
  // =========================================================================
  function recordBFS(g, startId) {
    const frames = [];
    const ids = GM.getSortedIds(g);
    if (!ids.length) {
      frames.push(snapshot(g, { algo: 'bfs', pill: 'Empty', title: 'Graph has no vertices', caption: 'Use + Vertex (or double-click canvas) to add vertices, or paste edges in Edit.', state: 'valid' }));
      return frames;
    }
    const start = ids.includes(startId) ? startId : ids[0];
    const adj = GM.getAdjacencyList(g);

    const visited = new Set();
    const levelOf = {};
    const levels = []; // array of arrays
    const queue = [];
    const nodeState = {};
    const nodeBadge = {};
    const edgeState = {};
    const edgeTag = {};
    const edgeSeen = new Set();
    const visitOrder = [];

    const makeAux = () => ({
      queue: [...queue],
      levels: levels.map((L) => [...L]),
      visitOrder: [...visitOrder],
      edgeCounts: {
        discovery: Object.values(edgeTag).filter((x) => x === 'D').length,
        cross: Object.values(edgeTag).filter((x) => x === 'C').length,
      },
    });

    frames.push(
      snapshot(g, {
        algo: 'bfs',
        pill: 'Init',
        title: `BFS from ${start}`,
        caption: `Initialize FIFO Queue with start vertex <strong>${start}</strong> at level <code>L₀</code>. Neighbors are scanned in alphabetical adjacency-list order.`,
        state: 'transition',
        badgeText: `BFS READY — START ${start}`,
        nodeState: { [start]: 'frontier' },
        nodeBadge: { [start]: 'L₀' },
        aux: { queue: [start], levels: [[start]], visitOrder: [start], edgeCounts: { discovery: 0, cross: 0 } },
      })
    );

    const runComponent = (rootV, compIdx) => {
      visited.add(rootV);
      levelOf[rootV] = 0;
      if (!levels[0]) levels[0] = [];
      levels[0].push(rootV);
      visitOrder.push(rootV);
      queue.push(rootV);
      nodeState[rootV] = 'frontier';
      nodeBadge[rootV] = 'L₀';

      if (compIdx > 0) {
        frames.push(
          snapshot(g, {
            algo: 'bfs',
            pill: `New Comp ${rootV}`,
            title: `Disconnected Component — Start BFS at ${rootV}`,
            caption: `Queue emptied while unvisited vertices remain! Restart BFS from <strong>${rootV}</strong> to build a complete <strong>BFS Spanning Forest</strong>.`,
            state: 'transition',
            badgeText: `SPANNING FOREST — COMPONENT ${compIdx + 1}`,
            nodeState,
            nodeBadge,
            edgeState,
            edgeTag,
            activeNode: rootV,
            aux: makeAux(),
          })
        );
      }

      while (queue.length > 0) {
        const u = queue.shift();
        nodeState[u] = 'active';

        frames.push(
          snapshot(g, {
            algo: 'bfs',
            pill: `Dequeue ${u}`,
            title: `Dequeue ${u} (Level L${levelOf[u]})`,
            caption: `Pop <strong>${u}</strong> from the front of the Queue and scan its adjacency list: <code>[${(adj.get(u) || []).map((x) => x.to).join(', ')}]</code>.`,
            state: 'transition',
            badgeText: `EXPANDING ${u} (L${levelOf[u]})`,
            nodeState,
            nodeBadge,
            edgeState,
            edgeTag,
            activeNode: u,
            aux: makeAux(),
          })
        );

        const neighbors = adj.get(u) || [];
        for (const nb of neighbors) {
          const v = nb.to;
          const ek = GM.edgeKey(u, v, g.directed);
          if (edgeSeen.has(ek)) continue;
          edgeSeen.add(ek);

          if (!visited.has(v)) {
            visited.add(v);
            const lvl = levelOf[u] + 1;
            levelOf[v] = lvl;
            if (!levels[lvl]) levels[lvl] = [];
            levels[lvl].push(v);
            visitOrder.push(v);
            queue.push(v);
            nodeState[v] = 'frontier';
            nodeBadge[v] = `L${lvl}`;
            edgeState[ek] = 'discovery';
            edgeTag[ek] = 'D';

            frames.push(
              snapshot(g, {
                algo: 'bfs',
                pill: `(${u},${v}) D`,
                title: `Discover ${v} via (${u}, ${v}) → Discovery Edge (D)`,
                caption: `<strong>${v}</strong> is unvisited! Label <code>(${u}, ${v})</code> as a <strong>Discovery Edge (D)</strong>, assign <strong>${v}</strong> to level <code>L${lvl}</code>, and enqueue <strong>${v}</strong>.`,
                state: 'transition',
                badgeText: `DISCOVERY EDGE (${u}, ${v}) → L${lvl}`,
                nodeState,
                nodeBadge,
                edgeState,
                edgeTag,
                activeNode: u,
                activeEdge: { from: u, to: v, key: ek },
                aux: makeAux(),
              })
            );
          } else {
            edgeState[ek] = 'cross';
            edgeTag[ek] = 'C';
            frames.push(
              snapshot(g, {
                algo: 'bfs',
                pill: `(${u},${v}) C`,
                title: `${v} Already Visited → Cross Edge (C)`,
                caption: `<strong>${v}</strong> was already visited (at level <code>L${levelOf[v]}</code>). Label <code>(${u}, ${v})</code> as a <strong>Cross Edge (C)</strong> — note BFS cross edges only connect vertices within ±1 level!`,
                state: 'transition',
                badgeText: `CROSS EDGE (${u}, ${v})`,
                nodeState,
                nodeBadge,
                edgeState,
                edgeTag,
                activeNode: u,
                activeEdge: { from: u, to: v, key: ek },
                aux: makeAux(),
              })
            );
          }
        }

        nodeState[u] = 'settled';
      }
    };

    runComponent(start, 0);
    let compIdx = 1;
    for (const id of ids) {
      if (!visited.has(id)) {
        runComponent(id, compIdx++);
      }
    }

    frames.push(
      snapshot(g, {
        algo: 'bfs',
        pill: 'Complete',
        title: `BFS Complete — ${levels.length} Level Set${levels.length > 1 ? 's' : ''}`,
        caption: `Levels: ${levels.map((L, i) => `<code>L${i}={${L.join(', ')}}</code>`).join(' · ')}. Visit order: <code>${visitOrder.join(', ')}</code>. Runs in <code>O(n + m)</code> on an Adjacency List vs <code>O(n²)</code> on an Adjacency Matrix.`,
        state: 'valid',
        badgeText: 'BFS COMPLETE',
        nodeState,
        nodeBadge,
        edgeState,
        edgeTag,
        aux: makeAux(),
      })
    );

    return frames;
  }

  // =========================================================================
  // 2. Depth-First Search (DFS)
  // =========================================================================
  function recordDFS(g, startId) {
    const frames = [];
    const ids = GM.getSortedIds(g);
    if (!ids.length) {
      frames.push(snapshot(g, { algo: 'dfs', pill: 'Empty', title: 'Graph has no vertices', caption: 'Use + Vertex (or double-click canvas) to add vertices, or paste edges in Edit.', state: 'valid' }));
      return frames;
    }
    const start = ids.includes(startId) ? startId : ids[0];
    const adj = GM.getAdjacencyList(g);

    const visited = new Set();
    const onStack = new Set();
    const stack = [];
    const visitOrder = [];
    const disc = {};
    const fin = {};
    let timer = 0;

    const nodeState = {};
    const nodeBadge = {};
    const edgeState = {};
    const edgeTag = {};
    const edgeSeen = new Set();

    const makeAux = () => ({
      stack: [...stack],
      visitOrder: [...visitOrder],
      disc: { ...disc },
      fin: { ...fin },
      edgeCounts: {
        discovery: Object.values(edgeTag).filter((x) => x === 'D').length,
        back: Object.values(edgeTag).filter((x) => x === 'B').length,
        other: Object.values(edgeTag).filter((x) => x === 'F' || x === 'C').length,
      },
    });

    frames.push(
      snapshot(g, {
        algo: 'dfs',
        pill: 'Init',
        title: `DFS from ${start}`,
        caption: `Start recursive Depth-First Search at <strong>${start}</strong>, exploring neighbors in alphabetical adjacency-list order.`,
        state: 'transition',
        badgeText: `DFS READY — START ${start}`,
        nodeState: { [start]: 'active' },
        aux: makeAux(),
      })
    );

    function dfs(u) {
      visited.add(u);
      onStack.add(u);
      stack.push(u);
      visitOrder.push(u);
      disc[u] = ++timer;
      nodeState[u] = 'active';
      nodeBadge[u] = `#${visitOrder.length}`;

      frames.push(
        snapshot(g, {
          algo: 'dfs',
          pill: `Visit ${u}`,
          title: `Enter dfs(${u}) — Visit #${visitOrder.length}`,
          caption: `Push <strong>${u}</strong> onto the call stack (discovery time <code>${disc[u]}</code>). Scan neighbors: <code>[${(adj.get(u) || []).map((x) => x.to).join(', ')}]</code>.`,
          state: 'transition',
          badgeText: `DFS VISIT ${u} (STACK DEPTH ${stack.length})`,
          nodeState,
          nodeBadge,
          edgeState,
          edgeTag,
          activeNode: u,
          aux: makeAux(),
        })
      );

      const neighbors = adj.get(u) || [];
      for (const nb of neighbors) {
        const v = nb.to;
        const ek = GM.edgeKey(u, v, g.directed);
        if (edgeSeen.has(ek)) continue;
        edgeSeen.add(ek);

        if (!visited.has(v)) {
          edgeState[ek] = 'discovery';
          edgeTag[ek] = 'D';
          nodeState[u] = 'frontier';
          frames.push(
            snapshot(g, {
              algo: 'dfs',
              pill: `(${u},${v}) D`,
              title: `Traverse (${u}, ${v}) → Discovery Edge (D)`,
              caption: `<strong>${v}</strong> is unvisited! Label <code>(${u}, ${v})</code> as a <strong>Discovery Edge (D)</strong> and recurse into <code>dfs(${v})</code>.`,
              state: 'transition',
              badgeText: `DISCOVERY EDGE (${u}, ${v})`,
              nodeState,
              nodeBadge,
              edgeState,
              edgeTag,
              activeNode: u,
              activeEdge: { from: u, to: v, key: ek },
              aux: makeAux(),
            })
          );
          dfs(v);
          nodeState[u] = 'active';
        } else {
          // Already visited! In undirected graphs every non-tree edge is a Back Edge (B).
          // In directed graphs distinguish Back (ancestor on stack), Forward, or Cross.
          let cls = 'back';
          let tag = 'B';
          let name = 'Back Edge (B)';
          let detail = `<strong>${v}</strong> is an ancestor on the recursion path — forms a cycle!`;
          if (g.directed && !onStack.has(v)) {
            if (disc[v] > disc[u]) {
              cls = 'cross';
              tag = 'F';
              name = 'Forward Edge (F)';
              detail = `<strong>${v}</strong> is an already-finished descendant.`;
            } else {
              cls = 'cross';
              tag = 'C';
              name = 'Cross Edge (C)';
              detail = `<strong>${v}</strong> belongs to an already-finished branch.`;
            }
          }
          edgeState[ek] = cls;
          edgeTag[ek] = tag;

          frames.push(
            snapshot(g, {
              algo: 'dfs',
              pill: `(${u},${v}) ${tag}`,
              title: `${v} Already Visited → ${name}`,
              caption: `Edge <code>(${u}, ${v})</code> leads to visited vertex <strong>${v}</strong>. ${detail}`,
              state: 'transition',
              badgeText: `${name.toUpperCase()}: (${u}, ${v})`,
              nodeState,
              nodeBadge,
              edgeState,
              edgeTag,
              activeNode: u,
              activeEdge: { from: u, to: v, key: ek },
              aux: makeAux(),
            })
          );
        }
      }

      onStack.delete(u);
      stack.pop();
      fin[u] = ++timer;
      nodeState[u] = 'settled';

      frames.push(
        snapshot(g, {
          algo: 'dfs',
          pill: `Backtrack ${u}`,
          title: `Finish dfs(${u}) — Backtrack${stack.length ? ` to ${stack[stack.length - 1]}` : ''}`,
          caption: `All incident edges of <strong>${u}</strong> are exhausted (finish time <code>${fin[u]}</code>). Pop <strong>${u}</strong> from the call stack${
            stack.length ? ` and resume <strong>${stack[stack.length - 1]}</strong>.` : '.'
          }`,
          state: 'transition',
          badgeText: `BACKTRACK FROM ${u}`,
          nodeState,
          nodeBadge,
          edgeState,
          edgeTag,
          activeNode: stack.length ? stack[stack.length - 1] : null,
          aux: makeAux(),
        })
      );
    }

    dfs(start);
    for (const id of ids) {
      if (!visited.has(id)) {
        dfs(id);
      }
    }

    frames.push(
      snapshot(g, {
        algo: 'dfs',
        pill: 'Complete',
        title: `DFS Complete — Visit Order: ${visitOrder.join(', ')}`,
        caption: `First-visited order: <code>${visitOrder.join(', ')}</code>. Discovery edges form a spanning tree/forest; back edges detect cycles.`,
        state: 'valid',
        badgeText: 'DFS COMPLETE',
        nodeState,
        nodeBadge,
        edgeState,
        edgeTag,
        aux: makeAux(),
      })
    );

    return frames;
  }

  // =========================================================================
  // 3. Dijkstra's Shortest-Path Algorithm (with Negative-Weight Trap Detector!)
  // =========================================================================
  function recordDijkstra(g, startId) {
    const frames = [];
    const ids = GM.getSortedIds(g);
    if (!ids.length) {
      frames.push(snapshot(g, { algo: 'dijkstra', pill: 'Empty', title: 'Graph has no vertices', caption: 'Use + Vertex (or double-click canvas) to add vertices, or paste edges in Edit.', state: 'valid' }));
      return frames;
    }
    const start = ids.includes(startId) ? startId : ids[0];
    const adj = GM.getAdjacencyList(g);

    const dist = {};
    const parent = {};
    const parentEdge = {};
    const settled = new Set();
    const relaxCounts = {};
    ids.forEach((id) => {
      dist[id] = id === start ? 0 : Infinity;
      parent[id] = null;
      parentEdge[id] = null;
      relaxCounts[id] = 0;
    });

    const tableRows = [
      {
        step: 'Init',
        popped: '—',
        treeEdge: '—',
        dists: { ...dist },
        settledAtStep: null,
        updatedKeys: [],
        updatesText: '—',
        broken: false,
      },
    ];

    let hadNegativeViolation = false;
    const violatedVertices = new Set();

    function buildVisualState(activeU = null, probeEdge = null, invalidEdgeKey = null) {
      const nodeState = {};
      const nodeBadge = {};
      const edgeState = {};
      const edgeTag = {};

      ids.forEach((id) => {
        if (violatedVertices.has(id)) nodeState[id] = 'invalid';
        else if (id === activeU) nodeState[id] = 'active';
        else if (settled.has(id)) nodeState[id] = 'settled';
        else if (dist[id] < Infinity) nodeState[id] = 'frontier';
        else nodeState[id] = 'idle';

        nodeBadge[id] = dist[id] === Infinity ? '∞' : String(dist[id]);
      });

      ids.forEach((id) => {
        const ek = parentEdge[id];
        if (!ek) return;
        if (settled.has(id)) {
          edgeState[ek] = 'discovery';
          edgeTag[ek] = 'SPT';
        } else {
          edgeState[ek] = 'tentative';
        }
      });

      if (probeEdge) {
        edgeState[probeEdge.key] = 'probe';
      }
      if (invalidEdgeKey) {
        edgeState[invalidEdgeKey] = 'invalid';
      }

      const pq = ids
        .filter((id) => !settled.has(id))
        .map((id) => ({ id, d: dist[id], via: parent[id] }))
        .sort((a, b) => (a.d !== b.d ? a.d - b.d : a.id.localeCompare(b.id)));

      let sptWeight = 0;
      ids.forEach((id) => {
        if (settled.has(id) && parent[id]) {
          const e = GM.findEdge(g, parent[id], id);
          if (e) sptWeight += e.w;
        }
      });

      return {
        nodeState,
        nodeBadge,
        edgeState,
        edgeTag,
        aux: {
          ids,
          pq,
          settled: [...settled],
          dist: { ...dist },
          relaxCounts: { ...relaxCounts },
          tableRows: tableRows.map((r) => ({ ...r, dists: { ...r.dists }, updatedKeys: [...r.updatedKeys] })),
          sptWeight,
          hadNegativeViolation,
        },
      };
    }

    const initVis = buildVisualState(null);
    frames.push(
      snapshot(g, {
        algo: 'dijkstra',
        pill: 'Init',
        title: `Dijkstra's Algorithm from ${start}`,
        caption: `Set <code>D[${start}] = 0</code> and <code>D[v] = ∞</code> for all other vertices. Repeatedly pop the minimum unsettled vertex from the Priority Queue, lock it into the <strong>Settled Cloud</strong>, and relax outgoing edges.`,
        state: 'transition',
        badgeText: `DIJKSTRA INIT — SOURCE ${start}`,
        ...initVis,
      })
    );

    let stepNum = 0;
    while (settled.size < ids.length) {
      // Find minimum unsettled vertex
      let u = null;
      for (const id of ids) {
        if (settled.has(id)) continue;
        if (u === null || dist[id] < dist[u] || (dist[id] === dist[u] && id < u)) {
          u = id;
        }
      }
      if (u === null || dist[u] === Infinity) break;

      stepNum++;
      settled.add(u);
      const treeEdgeStr = parent[u] ? `(${parent[u]},${u})` : '—';

      const currentRow = {
        step: String(stepNum),
        popped: u,
        treeEdge: treeEdgeStr,
        dists: { ...dist },
        settledAtStep: u,
        updatedKeys: [],
        updatesText: '—',
        broken: false,
      };
      tableRows.push(currentRow);

      const popVis = buildVisualState(u);
      frames.push(
        snapshot(g, {
          algo: 'dijkstra',
          pill: `Pop ${u}(${dist[u]})`,
          title: `Step ${stepNum}: Pop ${u} (D[${u}] = ${dist[u]}) → Lock into Cloud`,
          caption: `<strong>${u}</strong> has the smallest tentative distance (<code>${dist[u]}</code>). Lock <strong>${u}</strong> into the settled cloud${
            parent[u] ? ` via tree edge <code>(${parent[u]}, ${u})</code>` : ''
          } and relax its incident edges.`,
          state: 'transition',
          badgeText: `SETTLED ${u} WITH D[${u}] = ${dist[u]}`,
          activeNode: u,
          ...popVis,
        })
      );

      const updatesThisStep = [];
      const neighbors = adj.get(u) || [];
      for (const nb of neighbors) {
        const v = nb.to;
        const w = nb.w;
        const ek = GM.edgeKey(u, v, g.directed);
        const cand = dist[u] + w;

        if (settled.has(v)) {
          if (cand < dist[v]) {
            hadNegativeViolation = true;
            currentRow.broken = true;
            violatedVertices.add(v);
            const badVis = buildVisualState(u, null, ek);
            frames.push(
              snapshot(g, {
                algo: 'dijkstra',
                pill: `TRAP! (${u},${v})`,
                title: `NEGATIVE EDGE VIOLATION! Settled D[${v}] = ${dist[v]} Beaten by ${cand}!`,
                caption: `<strong>Cloud invariant broken!</strong> Edge <code>${u} → ${v} (${w})</code> gives <code>D[${u}] + (${w}) = ${dist[u]} + (${w}) = ${cand} &lt; ${dist[v]}</code>, but <strong>${v}</strong> was ALREADY settled and locked! Standard Dijkstra ignores settled vertices and outputs a <strong>wrong shortest distance</strong>.`,
                state: 'invalid',
                badgeText: `INVARIANT BROKEN — NEGATIVE EDGE (${u}→${v})`,
                activeNode: u,
                activeEdge: { from: u, to: v, key: ek },
                invalidEdge: ek,
                ...badVis,
              })
            );
          }
          continue;
        }

        if (cand < dist[v]) {
          const oldD = dist[v];
          dist[v] = cand;
          parent[v] = u;
          parentEdge[v] = ek;
          relaxCounts[v]++;
          currentRow.dists = { ...dist };
          if (!currentRow.updatedKeys.includes(v)) currentRow.updatedKeys.push(v);
          updatesThisStep.push(`${v}:${oldD === Infinity ? '∞' : oldD}→${cand}`);
          currentRow.updatesText = updatesThisStep.join(', ');

          const relVis = buildVisualState(u, { from: u, to: v, key: ek });
          frames.push(
            snapshot(g, {
              algo: 'dijkstra',
              pill: `Relax ${v}→${cand}`,
              title: `Relax (${u}, ${v}): D[${v}] improves ${oldD === Infinity ? '∞' : oldD} → ${cand}`,
              caption: `Check <code>D[${u}] + w(${u},${v}) = ${dist[u]} + ${w} = ${cand} &lt; ${
                oldD === Infinity ? '∞' : oldD
              }</code> → <strong>Update D[${v}] = ${cand}</strong> (parent <code>${u}</code>; relaxed ${relaxCounts[v]}×).`,
              state: 'transition',
              badgeText: `RELAXED D[${v}] = ${cand}`,
              activeNode: u,
              activeEdge: { from: u, to: v, key: ek },
              ...relVis,
            })
          );
        } else {
          const noVis = buildVisualState(u, { from: u, to: v, key: ek });
          frames.push(
            snapshot(g, {
              algo: 'dijkstra',
              pill: `Keep ${v}(${dist[v]})`,
              title: `Inspect (${u}, ${v}): No Improvement (${cand} ≥ ${dist[v]})`,
              caption: `Check <code>D[${u}] + w(${u},${v}) = ${dist[u]} + ${w} = ${cand} ≥ D[${v}] (${dist[v]})</code> — keep existing path to <strong>${v}</strong>.`,
              state: 'transition',
              badgeText: `NO RELAXATION ON (${u}, ${v})`,
              activeNode: u,
              activeEdge: { from: u, to: v, key: ek },
              ...noVis,
            })
          );
        }
      }
    }

    const finVis = buildVisualState(null);
    frames.push(
      snapshot(g, {
        algo: 'dijkstra',
        pill: hadNegativeViolation ? 'Finished (Wrong!)' : 'Complete',
        title: hadNegativeViolation
          ? `Dijkstra Finished — Locked Distances Are INCORRECT (Negative Weight!)`
          : `Dijkstra Complete — Shortest-Path Tree Weight = ${finVis.aux.sptWeight}`,
        caption: hadNegativeViolation
          ? `<strong>Settled-cloud invariant violated:</strong> A negative edge beat an already-settled vertex, so Dijkstra locked in incorrect distances (<code>${ids
              .map((id) => `${id}:${dist[id] === Infinity ? '∞' : dist[id]}`)
              .join(', ')}</code>). Dijkstra's proof requires non-negative edge weights (<code>w ≥ 0</code>).`
          : `Final shortest distances from <strong>${start}</strong>: <code>${ids
              .map((id) => `${id}:${dist[id] === Infinity ? '∞' : dist[id]}`)
              .join(', ')}</code>. SPT total weight = <strong>${finVis.aux.sptWeight}</strong>.`,
        state: hadNegativeViolation ? 'invalid' : 'valid',
        badgeText: hadNegativeViolation ? 'INVALID — NEGATIVE WEIGHT BROKE DIJKSTRA' : `SPT COMPLETE (WEIGHT ${finVis.aux.sptWeight})`,
        ...finVis,
      })
    );

    return frames;
  }

  // =========================================================================
  // 4. Prim's MST Algorithm (Prim-Jarník — Visualizes the Cut Property!)
  // =========================================================================
  function recordPrim(g, startId) {
    const frames = [];
    const ids = GM.getSortedIds(g);
    if (!ids.length) {
      frames.push(snapshot(g, { algo: 'prim', pill: 'Empty', title: 'Graph has no vertices', caption: 'Use + Vertex (or double-click canvas) to add vertices, or paste edges in Edit.', state: 'valid' }));
      return frames;
    }
    const start = ids.includes(startId) ? startId : ids[0];
    const adj = makeUndirectedAdj(g);

    const inTree = new Set();
    const key = {};
    const parent = {};
    const parentEdgeId = {};
    ids.forEach((id) => {
      key[id] = id === start ? 0 : Infinity;
      parent[id] = null;
      parentEdgeId[id] = null;
    });

    const mstEdges = []; // { u, v, w, edgeId }
    let totalWeight = 0;

    function buildState(activeU = null, probeEdge = null) {
      const nodeState = {};
      const nodeBadge = {};
      const edgeState = {};
      const edgeTag = {};

      ids.forEach((id) => {
        if (id === activeU) nodeState[id] = 'active';
        else if (inTree.has(id)) nodeState[id] = 'settled';
        else if (key[id] < Infinity) nodeState[id] = 'frontier';
        else nodeState[id] = 'idle';
        nodeBadge[id] = inTree.has(id) ? '∈ S' : key[id] === Infinity ? '∞' : `k=${key[id]}`;
      });

      // Highlight all edges crossing the Cut (S, V \ S)!
      const cutEdges = [];
      g.edges.forEach((e) => {
        const uIn = inTree.has(e.u);
        const vIn = inTree.has(e.v);
        if (uIn !== vIn) {
          edgeState[e.id] = 'cut';
          cutEdges.push(e);
        }
      });

      // Highlight accepted MST edges (overrides cut)
      mstEdges.forEach((me) => {
        edgeState[me.edgeId] = 'mst';
        edgeTag[me.edgeId] = 'MST';
      });

      if (probeEdge) {
        edgeState[probeEdge.key] = 'probe';
      }

      const pq = ids
        .filter((id) => !inTree.has(id))
        .map((id) => ({ id, d: key[id], via: parent[id] }))
        .sort((a, b) => (a.d !== b.d ? a.d - b.d : a.id.localeCompare(b.id)));

      return {
        nodeState,
        nodeBadge,
        edgeState,
        edgeTag,
        aux: {
          pq,
          mstEdges: mstEdges.map((e) => ({ ...e })),
          totalWeight,
          inTree: [...inTree],
          cutCount: cutEdges.length,
          directedNotice: g.directed,
        },
      };
    }

    frames.push(
      snapshot(g, {
        algo: 'prim',
        pill: 'Init',
        title: `Prim's MST from ${start}`,
        caption: `Grow one tree cloud <code>S</code> starting at <strong>${start}</strong>. At every step, the <strong>Cut Property</strong> guarantees that a minimum-weight edge crossing <code>(S, V \\ S)</code> is safe to add to the MST.${
          g.directed ? ' (Treating edges as undirected for MST.)' : ''
        }`,
        state: 'transition',
        badgeText: `PRIM INIT — START ${start}`,
        ...buildState(start),
      })
    );

    while (inTree.size < ids.length) {
      let u = null;
      for (const id of ids) {
        if (inTree.has(id)) continue;
        if (u === null || key[id] < key[u] || (key[id] === key[u] && id < u)) {
          u = id;
        }
      }
      if (u === null || key[u] === Infinity) break;

      inTree.add(u);
      if (parent[u]) {
        mstEdges.push({ u: parent[u], v: u, w: key[u], edgeId: parentEdgeId[u] });
        totalWeight += key[u];
      }

      const addVis = buildState(u);
      frames.push(
        snapshot(g, {
          algo: 'prim',
          pill: parent[u] ? `Add (${parent[u]},${u})=${key[u]}` : `Seed ${u}`,
          title: parent[u]
            ? `Cut Minimum: Add (${parent[u]}, ${u}) = ${key[u]} to MST`
            : `Add Start Vertex ${u} to Cloud S`,
          caption: parent[u]
            ? `Cheapest edge crossing the cut <code>(S, V \\ S)</code> is <strong>(${parent[u]}, ${u})</strong> with weight <strong>${key[u]}</strong>. Add <strong>${u}</strong> to <code>S</code> (MST weight = <strong>${totalWeight}</strong>).`
            : `Seed the MST cloud <code>S = {${u}}</code>. Amber dashed edges show the live cut <code>(S, V \\ S)</code>.`,
          state: 'transition',
          badgeText: parent[u] ? `ACCEPTED (${parent[u]},${u}) = ${key[u]} · TOTAL ${totalWeight}` : `SEED CLOUD S = {${u}}`,
          activeNode: u,
          activeEdge: parent[u] ? { from: parent[u], to: u, key: parentEdgeId[u] } : null,
          ...addVis,
        })
      );

      // Update keys of neighbors outside S
      const neighbors = adj.get(u) || [];
      for (const nb of neighbors) {
        const v = nb.to;
        if (inTree.has(v)) continue;
        if (nb.w < key[v]) {
          const oldK = key[v];
          key[v] = nb.w;
          parent[v] = u;
          parentEdgeId[v] = nb.edgeId;
          const upVis = buildState(u, { from: u, to: v, key: nb.edgeId });
          frames.push(
            snapshot(g, {
              algo: 'prim',
              pill: `PQ ${v}→${nb.w}`,
              title: `Update Frontier Key: ${v} via (${u}, ${v}) = ${nb.w}`,
              caption: `Edge <code>(${u}, ${v}) = ${nb.w}</code> beats previous cut key <code>${
                oldK === Infinity ? '∞' : oldK
              }</code> for <strong>${v}</strong>. Update <code>PQ[${v}] = ${nb.w}</code> (via <strong>${u}</strong>).`,
              state: 'transition',
              badgeText: `UPDATED PQ[${v}] = ${nb.w}`,
              activeNode: u,
              activeEdge: { from: u, to: v, key: nb.edgeId },
              ...upVis,
            })
          );
        }
      }
    }

    const unreachable = ids.length - inTree.size;
    const finVis = buildState(null);
    frames.push(
      snapshot(g, {
        algo: 'prim',
        pill: 'Complete',
        title: unreachable
          ? `Prim Complete on Component — Weight = ${totalWeight} (${unreachable} unreachable)`
          : `Prim's MST Complete — Total Weight = ${totalWeight}`,
        caption: `Selected ${mstEdges.length} edge(s) in order: <code>${mstEdges
          .map((e) => `${e.u}${e.v}(${e.w})`)
          .join(', ')}</code>. Total MST weight = <strong>${totalWeight}</strong>.${
          unreachable ? ` Note: ${unreachable} vertex(es) were in a disconnected component.` : ''
        }`,
        state: 'valid',
        badgeText: `MST COMPLETE — WEIGHT ${totalWeight}`,
        ...finVis,
      })
    );

    return frames;
  }

  // =========================================================================
  // 5. Kruskal's MST Algorithm (Partition ADT Smaller-Into-Larger + Cycle Highlight!)
  // =========================================================================
  const COMP_PALETTE = [
    '#2563eb', '#059669', '#d97706', '#7c3aed', '#db2777', '#0891b2', '#65a30d', '#ea580c',
  ];

  function findMstPathEdges(mstEdges, start, goal) {
    const adj = new Map();
    mstEdges.forEach((e) => {
      if (!adj.has(e.u)) adj.set(e.u, []);
      if (!adj.has(e.v)) adj.set(e.v, []);
      adj.get(e.u).push({ to: e.v, edgeId: e.id });
      adj.get(e.v).push({ to: e.u, edgeId: e.id });
    });
    const prev = new Map([[start, null]]);
    const q = [start];
    while (q.length) {
      const u = q.shift();
      if (u === goal) break;
      for (const nb of adj.get(u) || []) {
        if (!prev.has(nb.to)) {
          prev.set(nb.to, { from: u, edgeId: nb.edgeId });
          q.push(nb.to);
        }
      }
    }
    if (!prev.has(goal)) return { edgeIds: [], verts: [] };
    const edgeIds = [];
    const verts = [goal];
    let cur = goal;
    while (prev.get(cur)) {
      const step = prev.get(cur);
      edgeIds.push(step.edgeId);
      verts.push(step.from);
      cur = step.from;
    }
    verts.reverse();
    return { edgeIds, verts };
  }

  function recordKruskal(g) {
    const frames = [];
    const ids = GM.getSortedIds(g);
    if (!ids.length) {
      frames.push(snapshot(g, { algo: 'kruskal', pill: 'Empty', title: 'Graph has no vertices', caption: 'Use + Vertex (or double-click canvas) to add vertices, or paste edges in Edit.', state: 'valid' }));
      return frames;
    }

    // Deduplicate undirected edges and sort non-decreasing by weight
    const seen = new Set();
    const sortedEdges = [];
    g.edges.forEach((e) => {
      const k = GM.edgeKey(e.u, e.v, false);
      if (seen.has(k)) return;
      seen.add(k);
      const u = e.u < e.v ? e.u : e.v;
      const v = e.u < e.v ? e.v : e.u;
      sortedEdges.push({ id: e.id, u, v, w: e.w, status: 'pending' });
    });
    sortedEdges.sort((a, b) => (a.w !== b.w ? a.w - b.w : a.u !== b.u ? a.u.localeCompare(b.u) : a.v.localeCompare(b.v)));

    // Partition ADT (Disjoint Sets — explicit sets so smaller-into-larger merges are exact!)
    const compOf = {};
    const compMembers = new Map();
    const compColor = new Map();
    ids.forEach((id, i) => {
      compOf[id] = id;
      compMembers.set(id, [id]);
      compColor.set(id, COMP_PALETTE[i % COMP_PALETTE.length]);
    });

    const mstEdges = [];
    const rejectedIds = new Set();
    let totalWeight = 0;

    function buildState(cursorIdx, cycleInfo = null) {
      const nodeState = {};
      const nodeBadge = {};
      const nodeRingColor = {};
      const edgeState = {};
      const edgeTag = {};

      const activeComps = [...compMembers.entries()].map(([rep, members]) => ({
        rep,
        members: [...members].sort(),
        color: compColor.get(rep),
      }));

      ids.forEach((id) => {
        const rep = compOf[id];
        nodeState[id] = cycleInfo && cycleInfo.verts.includes(id) ? 'invalid' : 'idle';
        nodeBadge[id] = `{${rep}}`;
        nodeRingColor[id] = compColor.get(rep);
      });

      mstEdges.forEach((e) => {
        edgeState[e.id] = 'mst';
        edgeTag[e.id] = 'MST';
      });
      rejectedIds.forEach((id) => {
        edgeState[id] = 'reject';
        edgeTag[id] = '✕';
      });

      if (cycleInfo) {
        cycleInfo.edgeIds.forEach((eid) => {
          edgeState[eid] = 'cycle';
        });
        edgeState[cycleInfo.rejectedEdge.id] = 'invalid';
        edgeTag[cycleInfo.rejectedEdge.id] = 'CYCLE';
      } else if (cursorIdx >= 0 && cursorIdx < sortedEdges.length) {
        const cur = sortedEdges[cursorIdx];
        if (cur.status === 'pending') {
          edgeState[cur.id] = 'probe';
        }
      }

      return {
        nodeState,
        nodeBadge,
        nodeRingColor,
        edgeState,
        edgeTag,
        aux: {
          sortedEdges: sortedEdges.map((e) => ({ ...e })),
          cursorIdx,
          components: activeComps,
          mstEdges: mstEdges.map((e) => ({ ...e })),
          totalWeight,
          targetEdges: Math.max(0, ids.length - 1),
          directedNotice: g.directed,
        },
      };
    }

    frames.push(
      snapshot(g, {
        algo: 'kruskal',
        pill: 'Init',
        title: `Kruskal's MST — ${sortedEdges.length} Sorted Edges, ${ids.length} Singleton Sets`,
        caption: `Sort all edges in non-decreasing weight order and place each vertex into its own Partition set. Accept an edge iff its endpoints lie in <strong>different components</strong> (merging smaller into larger).`,
        state: 'transition',
        badgeText: `KRUSKAL INIT — ${ids.length} CLUSTERS`,
        ...buildState(-1),
      })
    );

    for (let idx = 0; idx < sortedEdges.length; idx++) {
      if (mstEdges.length === ids.length - 1) break;
      const e = sortedEdges[idx];
      const ru = compOf[e.u];
      const rv = compOf[e.v];

      // Inspect frame
      const inspVis = buildState(idx);
      frames.push(
        snapshot(g, {
          algo: 'kruskal',
          pill: `Check (${e.u},${e.v})=${e.w}`,
          title: `Inspect Edge (${e.u}, ${e.v}) = ${e.w}`,
          caption: `Check <code>find(${e.u}) = {${compMembers.get(ru).join(',')}}</code> vs <code>find(${e.v}) = {${compMembers.get(rv).join(',')}}</code>.`,
          state: 'transition',
          badgeText: `CHECKING (${e.u}, ${e.v}) = ${e.w}`,
          activeEdge: { from: e.u, to: e.v, key: e.id },
          ...inspVis,
        })
      );

      if (ru === rv) {
        // CYCLE DETECTED — EXPLICIT INVALID / REJECTED STATE!
        e.status = 'rejected';
        rejectedIds.add(e.id);
        const pathInfo = findMstPathEdges(mstEdges, e.u, e.v);
        const cycVis = buildState(idx, { ...pathInfo, rejectedEdge: e });
        const cycleStr = [...pathInfo.verts, pathInfo.verts[0]].join('–');

        frames.push(
          snapshot(g, {
            algo: 'kruskal',
            pill: `REJECT (${e.u},${e.v})`,
            title: `CYCLE DETECTED! Reject (${e.u}, ${e.v}) = ${e.w}`,
            caption: `<strong>Cycle Property violation!</strong> Both <strong>${e.u}</strong> and <strong>${e.v}</strong> are already in component <code>{${compMembers
              .get(ru)
              .join(', ')}}</code>. Adding <code>(${e.u}, ${e.v}) = ${e.w}</code> would close cycle <code>${cycleStr}</code> where <strong>(${e.u}, ${e.v})</strong> is the heaviest edge — <strong>REJECT</strong>!`,
            state: 'invalid',
            badgeText: `CYCLE DETECTED — REJECT (${e.u}, ${e.v}) = ${e.w}`,
            activeEdge: { from: e.u, to: e.v, key: e.id },
            invalidEdge: e.id,
            ...cycVis,
          })
        );
      } else {
        // ACCEPT & MERGE SMALLER INTO LARGER!
        e.status = 'accepted';
        mstEdges.push(e);
        totalWeight += e.w;

        const setU = compMembers.get(ru);
        const setV = compMembers.get(rv);
        let smallRep, largeRep;
        if (setU.length < setV.length || (setU.length === setV.length && ru > rv)) {
          smallRep = ru;
          largeRep = rv;
        } else {
          smallRep = rv;
          largeRep = ru;
        }
        const smallMembers = [...compMembers.get(smallRep)];
        const largeMembers = [...compMembers.get(largeRep)];
        smallMembers.forEach((m) => {
          compOf[m] = largeRep;
          compMembers.get(largeRep).push(m);
        });
        compMembers.get(largeRep).sort();
        compMembers.delete(smallRep);

        const accVis = buildState(idx);
        frames.push(
          snapshot(g, {
            algo: 'kruskal',
            pill: `ACCEPT (${e.u},${e.v})=${e.w}`,
            title: `Accept (${e.u}, ${e.v}) = ${e.w} — Union {${smallMembers.join(',')}} → {${largeMembers.join(',')}}`,
            caption: `Different components! Add <strong>(${e.u}, ${e.v}) = ${e.w}</strong> to the MST (weight = <strong>${totalWeight}</strong>, ${mstEdges.length}/${
              ids.length - 1
            } edges) and merge smaller set <code>{${smallMembers.join(', ')}}</code> into <code>{${largeMembers.join(', ')}}</code>.`,
            state: 'valid',
            badgeText: `ACCEPTED (${e.u}, ${e.v}) = ${e.w} · TOTAL ${totalWeight}`,
            activeEdge: { from: e.u, to: e.v, key: e.id },
            ...accVis,
          })
        );
      }
    }

    const forest = compMembers.size > 1;
    const finVis = buildState(sortedEdges.length);
    frames.push(
      snapshot(g, {
        algo: 'kruskal',
        pill: 'Complete',
        title: forest
          ? `Minimum Spanning Forest Complete (${compMembers.size} components) — Weight = ${totalWeight}`
          : `Kruskal's MST Complete — Total Weight = ${totalWeight}`,
        caption: `Selected ${mstEdges.length} edge(s): <code>${mstEdges.map((e) => `${e.u}${e.v}(${e.w})`).join(', ')}</code>. Total weight = <strong>${totalWeight}</strong>${
          forest ? ` across ${compMembers.size} disconnected components.` : '.'
        }`,
        state: 'valid',
        badgeText: forest ? `MSF COMPLETE (WEIGHT ${totalWeight})` : `MST COMPLETE (WEIGHT ${totalWeight})`,
        ...finVis,
      })
    );

    return frames;
  }

  // =========================================================================
  // Interactive SVG Graph Renderer (supports Editor + All 5 Graph Algorithms)
  // =========================================================================

  function ensureArrowDefs(svg) {
    let defs = svg.querySelector('defs#graph-defs');
    if (defs) return;
    defs = Core.svgEl('defs', { id: 'graph-defs' }, svg);
    const colors = [
      ['idle', 'var(--edge-stroke)'],
      ['probe', 'var(--blue)'],
      ['discovery', 'var(--green)'],
      ['mst', 'var(--green)'],
      ['back', 'var(--purple)'],
      ['cross', 'var(--purple)'],
      ['cut', 'var(--amber)'],
      ['tentative', 'var(--amber)'],
      ['invalid', 'var(--red)'],
      ['cycle', 'var(--red)'],
      ['reject', 'var(--red)'],
    ];
    colors.forEach(([name, fill]) => {
      const m = Core.svgEl(
        'marker',
        {
          id: `arrow-${name}`,
          viewBox: '0 0 10 10',
          refX: 8.5,
          refY: 5,
          markerWidth: 6,
          markerHeight: 6,
          orient: 'auto-start-reverse',
        },
        defs
      );
      Core.svgEl('path', { d: 'M 0 1.5 L 9.5 5 L 0 8.5 z', fill }, m);
    });
  }

  function edgeStyle(st, isHovered) {
    if (isHovered) return { stroke: 'var(--blue)', sw: 2.6, dash: null, op: 1, marker: 'probe' };
    switch (st) {
      case 'probe':
        return { stroke: 'var(--blue)', sw: 2.6, dash: null, op: 1, marker: 'probe' };
      case 'discovery':
      case 'mst':
        return { stroke: 'var(--green)', sw: 2.4, dash: null, op: 0.96, marker: 'discovery' };
      case 'back':
      case 'cross':
        return { stroke: 'var(--purple)', sw: 1.8, dash: '5 4', op: 0.9, marker: 'back' };
      case 'cut':
      case 'tentative':
        return { stroke: 'var(--amber)', sw: 2.0, dash: '4 4', op: 0.9, marker: 'cut' };
      case 'invalid':
        return { stroke: 'var(--red)', sw: 2.6, dash: '5 3', op: 1, marker: 'invalid' };
      case 'cycle':
        return { stroke: 'var(--red)', sw: 2.5, dash: null, op: 0.96, marker: 'cycle' };
      case 'reject':
        return { stroke: 'var(--red)', sw: 1.3, dash: '2 4', op: 0.4, marker: 'reject' };
      default:
        return { stroke: 'var(--edge-stroke)', sw: 1.5, dash: null, op: 0.85, marker: 'idle' };
    }
  }

  function nodeVisual(st, isHovered, customRing) {
    if (isHovered) return { fill: 'var(--blue-soft)', stroke: 'var(--blue)', text: 'var(--blue)', sw: 2.2 };
    if (st === 'invalid') return { fill: 'var(--red-soft)', stroke: 'var(--red)', text: 'var(--red)', sw: 2.3 };
    if (st === 'active') return { fill: 'var(--blue-soft)', stroke: 'var(--blue)', text: 'var(--blue)', sw: 2.2 };
    if (st === 'settled') return { fill: 'var(--green-soft)', stroke: 'var(--green)', text: 'var(--green)', sw: 2.1 };
    if (st === 'frontier') return { fill: 'var(--amber-soft)', stroke: 'var(--amber)', text: 'var(--ink)', sw: 2.0 };
    if (customRing) return { fill: 'var(--node-fill)', stroke: customRing, text: 'var(--ink)', sw: 2.2 };
    return { fill: 'var(--node-fill)', stroke: 'var(--node-stroke)', text: 'var(--ink)', sw: 1.5 };
  }

  function renderGraph(svg, worldG, g, frameA, frameB, t, ui = {}) {
    ensureArrowDefs(svg);
    Core.clearSvg(worldG);

    const activeData = (t >= 0.5 ? frameB?.data : frameA?.data) || {
      nodeState: {},
      nodeBadge: {},
      nodeRingColor: {},
      edgeState: {},
      edgeTag: {},
      activeEdge: null,
    };

    const nodeMap = new Map(g.nodes.map((n) => [n.id, n]));
    const hoverNode = ui.hoverNode || null;
    const hoverEdge = ui.hoverEdge || null;
    const edgeDraft = ui.edgeDraft || null;

    if (!g.nodes.length) {
      const txt = Core.svgEl('text', { x: 360, y: 210, class: 'svg-meta', 'font-size': 12.5 }, worldG);
      txt.textContent = 'Double-click to add vertices, or use + Vertex / Edit';
      return { x: 0, y: 0, w: 720, h: 420 };
    }

    const R = 20;
    const edgeG = Core.svgEl('g', {}, worldG);
    const labelG = Core.svgEl('g', {}, worldG);
    const nodeG = Core.svgEl('g', {}, worldG);
    const badgeG = Core.svgEl('g', {}, worldG);

    const dirSet = new Set(g.directed ? g.edges.map((e) => `${e.u}->${e.v}`) : []);
    const placedLabels = [];
    const edgeSegments = []; // sampled polylines for exact badge clearance

    function distPointToSeg(px, py, x1, y1, x2, y2) {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const l2 = dx * dx + dy * dy;
      if (l2 < 1e-4) return Math.hypot(px - x1, py - y1);
      const s = Core.clamp(((px - x1) * dx + (py - y1) * dy) / l2, 0, 1);
      return Math.hypot(px - (x1 + s * dx), py - (y1 + s * dy));
    }

    g.edges.forEach((e) => {
      const u = nodeMap.get(e.u);
      const v = nodeMap.get(e.v);
      if (!u || !v) return;

      const dx = v.x - u.x;
      const dy = v.y - u.y;
      const len = Math.max(1, Math.hypot(dx, dy));
      const ux = dx / len;
      const uy = dy / len;
      const px = -uy;
      const py = ux;

      const hasReverse = g.directed && dirSet.has(`${e.v}->${e.u}`);
      let curve = hasReverse ? 24 : 0;

      // Auto-curve away if any third vertex sits too close to this straight edge
      if (!curve) {
        let worstPush = 0;
        for (const other of g.nodes) {
          if (other.id === e.u || other.id === e.v) continue;
          const vx = other.x - u.x;
          const vy = other.y - u.y;
          const proj = vx * ux + vy * uy;
          if (proj <= R || proj >= len - R) continue;
          const signedPerp = vx * px + vy * py;
          const absPerp = Math.abs(signedPerp);
          const clearance = R + 22;
          if (absPerp < clearance) {
            const dir = signedPerp >= 0 ? -1 : 1;
            const push = dir * (clearance - absPerp + 30);
            if (Math.abs(push) > Math.abs(worstPush)) worstPush = push;
          }
        }
        curve = worstPush;
      }

      // Tangent-aligned endpoints on circle circumference
      const ctrlX = (u.x + v.x) / 2 + px * curve;
      const ctrlY = (u.y + v.y) / 2 + py * curve;
      const sdx = ctrlX - u.x;
      const sdy = ctrlY - u.y;
      const slen = Math.max(1, Math.hypot(sdx, sdy));
      const edx = v.x - ctrlX;
      const edy = v.y - ctrlY;
      const elen = Math.max(1, Math.hypot(edx, edy));

      const sx = u.x + (sdx / slen) * (R + 1);
      const sy = u.y + (sdy / slen) * (R + 1);
      const ex = v.x - (edx / elen) * (R + (g.directed ? 5 : 1));
      const ey = v.y - (edy / elen) * (R + (g.directed ? 5 : 1));
      const mx = ctrlX;
      const my = ctrlY;

      // Record segments for badge collision avoidance
      if (curve) {
        const pts = [0, 0.25, 0.5, 0.75, 1].map((s) => Core.quadBezier({ x: sx, y: sy }, { x: mx, y: my }, { x: ex, y: ey }, s));
        for (let k = 0; k < pts.length - 1; k++) {
          edgeSegments.push([pts[k].x, pts[k].y, pts[k + 1].x, pts[k + 1].y]);
        }
      } else {
        edgeSegments.push([sx, sy, ex, ey]);
      }

      const isHov = hoverEdge === e.id || (hoverNode && (e.u === hoverNode || e.v === hoverNode));
      const stName = activeData.edgeState[e.id] || 'idle';
      const st = edgeStyle(stName, isHov);

      const dStr = curve
        ? `M ${sx.toFixed(1)} ${sy.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`
        : `M ${sx.toFixed(1)} ${sy.toFixed(1)} L ${ex.toFixed(1)} ${ey.toFixed(1)}`;

      Core.svgEl(
        'path',
        {
          d: dStr,
          fill: 'none',
          stroke: 'transparent',
          'stroke-width': 16,
          class: 'graph-edge-hit',
          'data-edge-id': e.id,
          'data-edge-u': e.u,
          'data-edge-v': e.v,
        },
        edgeG
      );

      Core.svgEl(
        'path',
        {
          d: dStr,
          fill: 'none',
          stroke: st.stroke,
          'stroke-width': st.sw,
          'stroke-dasharray': st.dash,
          'stroke-opacity': st.op,
          'stroke-linecap': 'round',
          'marker-end': g.directed ? `url(#arrow-${st.marker})` : null,
          'pointer-events': 'none',
        },
        edgeG
      );

      if (activeData.activeEdge && activeData.activeEdge.key === e.id && t > 0.02 && t < 0.98) {
        const forward = activeData.activeEdge.from === e.u;
        const p0 = forward ? { x: sx, y: sy } : { x: ex, y: ey };
        const p2 = forward ? { x: ex, y: ey } : { x: sx, y: sy };
        const cur = Core.quadBezier(p0, { x: mx, y: my }, p2, t);
        Core.svgEl(
          'circle',
          {
            cx: cur.x.toFixed(1),
            cy: cur.y.toFixed(1),
            r: 4.5,
            fill: stName === 'invalid' ? 'var(--red)' : 'var(--blue)',
            'pointer-events': 'none',
          },
          edgeG
        );
      }

      // Place edge weight at clearest point along edge (slides away if crossing another label/node)
      const tag = activeData.edgeTag[e.id];
      const showShortTag = tag === 'D' || tag === 'B' || tag === 'C' || tag === 'F';
      const labelText = showShortTag ? `${e.w} (${tag})` : String(e.w);
      const pw = Math.max(16, labelText.length * 6.8 + 6);
      const ph = 15;

      const sCandidates = [0.5, 0.37, 0.63, 0.28, 0.72];
      let bestPt = null;
      let bestScore = -Infinity;
      for (const s of sCandidates) {
        const pt = curve
          ? Core.quadBezier({ x: sx, y: sy }, { x: mx, y: my }, { x: ex, y: ey }, s)
          : { x: Core.lerp(sx, ex, s), y: Core.lerp(sy, ey, s) };
        let minD = Infinity;
        for (const other of g.nodes) {
          const d = Math.hypot(pt.x - other.x, pt.y - other.y) - R;
          if (d < minD) minD = d;
        }
        for (const pl of placedLabels) {
          const d = Math.hypot(pt.x - pl.x, pt.y - pl.y) - 18;
          if (d < minD) minD = d;
        }
        const score = minD - Math.abs(s - 0.5) * 14;
        if (score > bestScore) {
          bestScore = score;
          bestPt = pt;
        }
      }
      const lx = bestPt.x;
      const ly = bestPt.y;
      placedLabels.push({ x: lx, y: ly });

      const txtFill =
        stName === 'invalid' || stName === 'cycle' || e.w < 0
          ? 'var(--red)'
          : stName === 'discovery' || stName === 'mst'
          ? 'var(--green)'
          : stName === 'back' || stName === 'cross'
          ? 'var(--purple)'
          : isHov || stName === 'probe'
          ? 'var(--blue)'
          : 'var(--ink-secondary)';

      const lg = Core.svgEl(
        'g',
        {
          class: 'graph-edge-hit',
          'data-edge-id': e.id,
          'data-edge-u': e.u,
          'data-edge-v': e.v,
        },
        labelG
      );
      Core.svgEl(
        'rect',
        {
          x: (lx - pw / 2).toFixed(1),
          y: (ly - ph / 2).toFixed(1),
          width: pw.toFixed(1),
          height: ph,
          rx: 3,
          fill: 'var(--bg)',
        },
        lg
      );
      const wt = Core.svgEl(
        'text',
        {
          x: lx.toFixed(1),
          y: (ly + 0.5).toFixed(1),
          class: 'svg-edge-lbl',
          fill: txtFill,
        },
        lg
      );
      wt.textContent = labelText;
    });

    if (edgeDraft && nodeMap.has(edgeDraft.fromId)) {
      const src = nodeMap.get(edgeDraft.fromId);
      Core.svgEl(
        'line',
        {
          x1: src.x,
          y1: src.y,
          x2: edgeDraft.x,
          y2: edgeDraft.y,
          stroke: 'var(--blue)',
          'stroke-width': 1.8,
          'stroke-dasharray': '4 4',
          'pointer-events': 'none',
        },
        edgeG
      );
    }

    // 12 candidate angles around each vertex for optimal zero-overlap badge placement
    const BADGE_ANGLES = [
      -Math.PI / 2,
      -Math.PI / 4,
      (-3 * Math.PI) / 4,
      0,
      Math.PI,
      Math.PI / 4,
      (3 * Math.PI) / 4,
      Math.PI / 2,
      -Math.PI / 6,
      (-5 * Math.PI) / 6,
      Math.PI / 6,
      (5 * Math.PI) / 6,
    ];

    g.nodes.forEach((n) => {
      const stName = activeData.nodeState[n.id] || 'idle';
      const customRing = activeData.nodeRingColor ? activeData.nodeRingColor[n.id] : null;
      const isHov = hoverNode === n.id || (ui.selectedNode === n.id);
      const vis = nodeVisual(stName, isHov, customRing);

      const ng = Core.svgEl(
        'g',
        {
          transform: `translate(${n.x.toFixed(1)}, ${n.y.toFixed(1)})`,
          class: 'graph-node-hit',
          'data-node-id': n.id,
        },
        nodeG
      );

      Core.svgEl(
        'circle',
        {
          r: R,
          fill: vis.fill,
          stroke: vis.stroke,
          'stroke-width': vis.sw,
        },
        ng
      );

      const keyFontSize = n.id.length >= 4 ? 10 : n.id.length === 3 ? 11.5 : null;
      const kt = Core.svgEl('text', { y: 0.5, class: 'svg-key', fill: vis.text, 'font-size': keyFontSize }, ng);
      kt.textContent = n.id;

      const badge = activeData.nodeBadge[n.id];
      if (badge !== undefined && badge !== null && badge !== '') {
        const badgeStr = String(badge);
        const bw = Math.max(18, badgeStr.length * 6.5 + 6);
        const bh = 14;
        const distOut = R + 14;

        let bestX = n.x;
        let bestY = n.y - distOut;
        let bestClear = -Infinity;

        for (let ai = 0; ai < BADGE_ANGLES.length; ai++) {
          const ang = BADGE_ANGLES[ai];
          const cx = n.x + Math.cos(ang) * distOut;
          const cy = n.y + Math.sin(ang) * distOut;
          let minD = Infinity;
          for (const seg of edgeSegments) {
            const d = distPointToSeg(cx, cy, seg[0], seg[1], seg[2], seg[3]);
            if (d < minD) minD = d;
          }
          for (const other of g.nodes) {
            if (other.id === n.id) continue;
            const d = Math.hypot(cx - other.x, cy - other.y) - R;
            if (d < minD) minD = d;
          }
          for (const pl of placedLabels) {
            const d = Math.hypot(cx - pl.x, cy - pl.y) - 10;
            if (d < minD) minD = d;
          }
          // Gentle preference for cleaner cardinal positions on near-ties
          const score = minD - ai * 0.15;
          if (score > bestClear) {
            bestClear = score;
            bestX = cx;
            bestY = cy;
          }
        }
        placedLabels.push({ x: bestX, y: bestY });

        const badgeColor =
          stName === 'invalid'
            ? 'var(--red)'
            : stName === 'settled'
            ? 'var(--green)'
            : stName === 'active'
            ? 'var(--blue)'
            : customRing || 'var(--ink-secondary)';

        Core.svgEl(
          'rect',
          {
            x: (bestX - bw / 2).toFixed(1),
            y: (bestY - bh / 2).toFixed(1),
            width: bw.toFixed(1),
            height: bh,
            rx: 3,
            fill: 'var(--bg)',
            'pointer-events': 'none',
          },
          badgeG
        );
        const bt = Core.svgEl(
          'text',
          {
            x: bestX.toFixed(1),
            y: (bestY + 0.5).toFixed(1),
            class: 'svg-meta',
            'font-size': 10.5,
            'font-weight': 600,
            fill: badgeColor,
          },
          badgeG
        );
        bt.textContent = badgeStr;
      }
    });

    return GM.computeGraphBounds(g);
  }

  NS.GraphAlgos = {
    recordBFS,
    recordDFS,
    recordDijkstra,
    recordPrim,
    recordKruskal,
    renderGraph,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = NS.GraphAlgos;
  }
})(typeof window !== 'undefined' ? window : globalThis);
