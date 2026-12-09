(function (root) {
  'use strict';

  const NS = root.AlgoStudio;
  const Core = NS.Core;
  const AVL = NS.AVL;
  const Tree24 = NS.Tree24;
  const Heap = NS.Heap;
  const GM = NS.GraphModel;
  const GA = NS.GraphAlgos;

  const dom = {
    app: document.getElementById('app'),
    sidebarNav: document.getElementById('sidebar-nav'),
    themeBtn: document.getElementById('theme-btn'),
    toolbar: document.getElementById('toolbar'),
    stage: document.getElementById('stage'),
    stageSvg: document.getElementById('stage-svg'),
    stageWorld: document.getElementById('stage-world'),
    zoomInBtn: document.getElementById('zoom-in-btn'),
    zoomOutBtn: document.getElementById('zoom-out-btn'),
    zoomFitBtn: document.getElementById('zoom-fit-btn'),
    stepText: document.getElementById('step-text'),
    stepDots: document.getElementById('step-dots'),
    stepCount: document.getElementById('step-count'),
    btnPrev: document.getElementById('btn-prev'),
    btnNext: document.getElementById('btn-next'),
    panelTabs: document.getElementById('panel-tabs'),
    panelBody: document.getElementById('panel-body'),
    edgePopover: document.getElementById('edge-popover'),
    edgePopLabel: document.getElementById('edge-pop-label'),
    edgePopWeight: document.getElementById('edge-pop-weight'),
    edgePopSave: document.getElementById('edge-pop-save'),
    edgePopDel: document.getElementById('edge-pop-del'),
    edgePopClose: document.getElementById('edge-pop-close'),
  };

  const GRAPH_MODULES = new Set(['graph-editor', 'bfs', 'dfs', 'dijkstra', 'prim', 'kruskal']);

  const PANEL_TABS = {
    'graph-editor': [
      { id: 'both', label: 'Matrix & List' },
      { id: 'edit', label: 'Edit' },
    ],
    bfs: [
      { id: 'trace', label: 'Trace' },
      { id: 'both', label: 'Matrix & List' },
      { id: 'edit', label: 'Edit' },
    ],
    dfs: [
      { id: 'trace', label: 'Trace' },
      { id: 'both', label: 'Matrix & List' },
      { id: 'edit', label: 'Edit' },
    ],
    dijkstra: [
      { id: 'trace', label: 'Table' },
      { id: 'both', label: 'Matrix & List' },
      { id: 'edit', label: 'Edit' },
    ],
    prim: [
      { id: 'trace', label: 'Trace' },
      { id: 'both', label: 'Matrix & List' },
      { id: 'edit', label: 'Edit' },
    ],
    kruskal: [
      { id: 'trace', label: 'Trace' },
      { id: 'both', label: 'Matrix & List' },
      { id: 'edit', label: 'Edit' },
    ],
  };

  const state = {
    module: 'avl',
    panelTab: 'trace',
    avl: {
      preset: 'problem51',
      tree: AVL.PRESETS.problem51.build(),
      replaceMode: 'predecessor',
      frames: [],
      idx: 0,
      input: '41',
    },
    tree24: {
      preset: 'problem61T1',
      tree: Tree24.PRESETS.problem61T1.build(),
      promoteMode: 'k3',
      frames: [],
      idx: 0,
      input: '99',
    },
    heap: {
      preset: 'problem41',
      mode: 'max',
      items: Heap.wrapValues(Heap.PRESETS.problem41.values),
      frames: [],
      idx: 0,
      input: '68',
    },
    heapsort: {
      preset: 'problem41',
      items: Heap.wrapValues(Heap.PRESETS.problem41.values),
      input: Heap.PRESETS.problem41.values.join(', '),
      frames: [],
      idx: 0,
    },
    graph: {
      preset: 'problem72',
      data: GM.PRESETS.problem72.build(),
      startVertex: 'A',
      tool: 'move',
      hoverNode: null,
      hoverEdge: null,
      connectSource: null,
      edgeDraft: null,
      draggingNodeId: null,
      popoverEdge: null,
    },
  };

  state.avl.frames = [
    AVL.snapshot(state.avl.tree, {
      pill: 'Ready',
      title: 'AVL Tree',
      caption: 'Enter a key (or comma-separated keys) to Insert, Delete, or Search. Try <code>41</code> (Insert) or <code>85</code> (Delete).',
      state: 'valid',
    }),
  ];

  state.tree24.frames = [
    Tree24.snapshot(state.tree24.tree, {
      pill: 'Ready',
      title: '(2,4) Tree',
      caption: 'Try <code>99</code> (Insert) for a cascading split, <code>10</code> (Delete) for a transfer, or switch to Tree T₂.',
      state: 'valid',
    }),
  ];

  state.heap.frames = [
    Heap.snapshot(state.heap.items, {
      mode: 'max',
      pill: 'Unordered',
      title: 'Unordered array',
      caption: 'Click <strong>Heapify</strong> for bottom-up <code>buildHeap</code>, or enter a number and click <strong>Insert</strong>.',
      state: 'invalid',
    }),
  ];

  state.heapsort.frames = Heap.recordHeapSort(state.heapsort.items, false).frames;

  // =========================================================================
  // Viewport & Step-by-Step Controller
  // =========================================================================
  const viewport = new Core.StageViewport(dom.stageSvg);
  let lastRendered = { frameA: null, frameB: null, t: 0, idx: 0 };

  const stepper = new Core.TimelineController({
    onRender(frameA, frameB, easedT, displayIdx) {
      lastRendered = { frameA, frameB, t: easedT, idx: displayIdx };
      renderStage(frameA, frameB, easedT);
    },
    onFrameChange(frame, idx) {
      if (state[state.module] && 'idx' in state[state.module]) {
        state[state.module].idx = idx;
      }
      if (state.module === 'heap' && frame?.data?.mode && frame.data.mode !== state.heap.mode) {
        state.heap.mode = frame.data.mode;
        dom.toolbar.querySelectorAll('[data-hmode]').forEach((b) => {
          b.classList.toggle('active', b.dataset.hmode === state.heap.mode);
        });
        const extBtn = document.getElementById('heap-ext');
        if (extBtn) extBtn.textContent = state.heap.mode === 'max' ? 'removeMax' : 'removeMin';
      }
      renderStepBar(frame, idx);
      if (GRAPH_MODULES.has(state.module)) {
        renderPanelBody(frame);
      }
    },
    onStateChange(st) {
      dom.btnPrev.disabled = st.length <= 1 || st.index <= 0;
      dom.btnNext.disabled = st.length <= 1 || st.index >= st.length - 1;
      dom.stepCount.textContent = st.length > 1 ? `${st.index + 1} / ${st.length}` : '';
      dom.stepDots.querySelectorAll('.step-dot').forEach((d, i) => {
        d.classList.toggle('active', i === st.index);
      });
    },
  });
  stepper.baseTransitionMs = 520;

  function renderStage(frameA, frameB, t) {
    if (state.module === 'avl') {
      AVL.renderInterpolated(dom.stageWorld, frameA, frameB, t, { showBadges: true });
    } else if (state.module === 'tree24') {
      Tree24.renderInterpolated(dom.stageWorld, frameA, frameB, t, { showLeaves: true });
    } else if (state.module === 'heap' || state.module === 'heapsort') {
      Heap.renderInterpolated(dom.stageWorld, frameA, frameB, t);
    } else if (GRAPH_MODULES.has(state.module)) {
      GA.renderGraph(dom.stageSvg, dom.stageWorld, state.graph.data, frameA, frameB, t, {
        hoverNode: state.graph.hoverNode,
        hoverEdge: state.graph.hoverEdge,
        selectedNode: state.graph.connectSource,
        edgeDraft: state.graph.edgeDraft,
      });
    }
  }

  function computeModuleBounds(frames) {
    if (state.module === 'avl') return AVL.computeUnifiedBounds(frames);
    if (state.module === 'tree24') return Tree24.computeUnifiedBounds(frames, true);
    if (state.module === 'heap' || state.module === 'heapsort') return Heap.computeUnifiedBounds(frames);
    if (GRAPH_MODULES.has(state.module)) return GM.computeGraphBounds(state.graph.data);
    return { x: 0, y: 0, w: 720, h: 400 };
  }

  function redrawCurrent() {
    renderStage(lastRendered.frameA, lastRendered.frameB, lastRendered.t);
  }

  function renderStepBar(frame, idx) {
    if (!frame) {
      dom.stepText.innerHTML = '';
      dom.stepText.className = 'step-text';
      return;
    }
    dom.stepText.className = 'step-text' + (frame.state === 'invalid' ? ' is-invalid' : '');
    dom.stepText.innerHTML = frame.caption || frame.title || '';
    dom.stepDots.querySelectorAll('.step-dot').forEach((d, i) => {
      d.classList.toggle('active', i === idx);
    });
  }

  function renderStepDots(frames) {
    dom.stepDots.innerHTML = '';
    if (!frames || frames.length <= 1 || frames.length > 24) return;
    frames.forEach((f, i) => {
      const dot = document.createElement('button');
      dot.className = 'step-dot' + (f.state === 'invalid' ? ' invalid' : '');
      dot.title = `${i + 1}. ${f.pill}`;
      dot.addEventListener('click', () => stepper.stepTo(i, true));
      dom.stepDots.appendChild(dot);
    });
  }

  let pendingAdvanceRaf = null;

  function activeStepIdx() {
    return stepper._mode === 'step' ? stepper._stepTarget : stepper.currentIndex;
  }

  function cancelPendingAdvance() {
    if (pendingAdvanceRaf !== null) {
      cancelAnimationFrame(pendingAdvanceRaf);
      pendingAdvanceRaf = null;
    }
  }

  function loadFrames(frames, opts = {}) {
    cancelPendingAdvance();
    renderStepDots(frames);
    const startIdx = Core.clamp(opts.startIndex || 0, 0, Math.max(0, frames.length - 1));
    const bounds = computeModuleBounds(frames);
    if (opts.fit !== false) {
      viewport.setBounds(bounds, true);
    } else {
      viewport._contentBounds = bounds;
    }
    stepper.setFrames(frames, startIdx);
    if (opts.advanceTo !== undefined && opts.advanceTo < frames.length && opts.advanceTo !== startIdx) {
      const target = opts.advanceTo;
      pendingAdvanceRaf = requestAnimationFrame(() => {
        pendingAdvanceRaf = null;
        stepper.stepTo(target, true);
      });
    } else if (opts.advanceOne && startIdx + 1 < frames.length) {
      pendingAdvanceRaf = requestAnimationFrame(() => {
        pendingAdvanceRaf = null;
        stepper.stepTo(startIdx + 1, true);
      });
    }
  }

  /**
   * Append a new operation's frames onto the module's continuous history timeline
   * so Prev walks seamlessly back across every previous operation.
   */
  function appendHistory(modState, branchIdx, opFrames, skipFirst = true) {
    const prefix = modState.frames.slice(0, branchIdx + 1);
    const tail = skipFirst && opFrames.length > 1 ? opFrames.slice(1) : opFrames;
    modState.frames = prefix.concat(tail);
    const nextIdx = Math.min(modState.frames.length - 1, branchIdx + 1);
    modState.idx = nextIdx;
    loadFrames(modState.frames, { startIndex: branchIdx, advanceTo: nextIdx, fit: true });
  }

  // =========================================================================
  // Single-Row Minimal Toolbar per Module
  // =========================================================================
  const SIDEBAR_ICON =
    '<svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M2 3.5h10M2 7h10M2 10.5h10" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>';

  function renderToolbar() {
    closeEdgePopover();
    const m = state.module;
    const toggleBtn = `<button class="btn btn-ghost" id="toggle-sidebar-btn" title="Toggle sidebar">${SIDEBAR_ICON}</button>`;

    if (m === 'avl') {
      const presets = Object.entries(AVL.PRESETS)
        .map(([k, p]) => `<option value="${k}"${state.avl.preset === k ? ' selected' : ''}>${Core.escapeHtml(p.name)}</option>`)
        .join('');
      dom.toolbar.innerHTML = `
        ${toggleBtn}
        <select class="select" id="avl-preset">${presets}</select>
        <button class="btn" id="avl-reset" title="Reload preset">Reset</button>
        <span class="toolbar-sep"></span>
        <div class="toolbar-group">
          <input class="input input-key" id="avl-input" type="text" placeholder="key or 10,20" value="${Core.escapeHtml(state.avl.input)}" />
          <button class="btn btn-solid" id="avl-ins">Insert</button>
          <button class="btn" id="avl-del">Delete</button>
          <button class="btn" id="avl-search">Search</button>
        </div>
        <span class="toolbar-spacer"></span>
        <div class="toolbar-group">
          <div class="seg" title="2-child deletion replacement">
            <button data-rep="predecessor" class="${state.avl.replaceMode === 'predecessor' ? 'active' : ''}">Pred</button>
            <button data-rep="successor" class="${state.avl.replaceMode === 'successor' ? 'active' : ''}">Succ</button>
          </div>
          <button class="btn" id="avl-clear">Clear</button>
        </div>
      `;
      bindToolbarCommon();
      bindAvlToolbar();
      return;
    }

    if (m === 'tree24') {
      const presets = Object.entries(Tree24.PRESETS)
        .map(([k, p]) => `<option value="${k}"${state.tree24.preset === k ? ' selected' : ''}>${Core.escapeHtml(p.name)}</option>`)
        .join('');
      dom.toolbar.innerHTML = `
        ${toggleBtn}
        <select class="select" id="t24-preset">${presets}</select>
        <button class="btn" id="t24-reset" title="Reload preset">Reset</button>
        <span class="toolbar-sep"></span>
        <div class="toolbar-group">
          <input class="input input-key" id="t24-input" type="text" placeholder="key or 10,20" value="${Core.escapeHtml(state.tree24.input)}" />
          <button class="btn btn-solid" id="t24-ins">Insert</button>
          <button class="btn" id="t24-del">Delete</button>
          <button class="btn" id="t24-search">Search</button>
        </div>
        <span class="toolbar-spacer"></span>
        <div class="toolbar-group">
          <div class="seg" title="Overflow promotion key">
            <button data-promo="k3" class="${state.tree24.promoteMode === 'k3' ? 'active' : ''}">k₃</button>
            <button data-promo="k2" class="${state.tree24.promoteMode === 'k2' ? 'active' : ''}">k₂</button>
          </div>
          <button class="btn" id="t24-clear">Clear</button>
        </div>
      `;
      bindToolbarCommon();
      bindTree24Toolbar();
      return;
    }

    if (m === 'heap') {
      const presets = Object.entries(Heap.PRESETS)
        .map(([k, p]) => `<option value="${k}"${state.heap.preset === k ? ' selected' : ''}>${Core.escapeHtml(p.name)}</option>`)
        .join('');
      const extLbl = state.heap.mode === 'max' ? 'removeMax' : 'removeMin';
      dom.toolbar.innerHTML = `
        ${toggleBtn}
        <select class="select" id="heap-preset">${presets}</select>
        <button class="btn" id="heap-reset" title="Reload preset">Reset</button>
        <div class="seg">
          <button data-hmode="max" class="${state.heap.mode === 'max' ? 'active' : ''}">Max</button>
          <button data-hmode="min" class="${state.heap.mode === 'min' ? 'active' : ''}">Min</button>
        </div>
        <span class="toolbar-sep"></span>
        <div class="toolbar-group">
          <input class="input input-key" id="heap-input" type="text" placeholder="key or list" value="${Core.escapeHtml(state.heap.input)}" />
          <button class="btn btn-solid" id="heap-ins">Insert</button>
          <button class="btn" id="heap-ext">${extLbl}</button>
          <button class="btn" id="heap-build">Heapify</button>
        </div>
        <span class="toolbar-spacer"></span>
        <div class="toolbar-group">
          <button class="btn" id="heap-clear">Clear</button>
        </div>
      `;
      bindToolbarCommon();
      bindHeapToolbar();
      return;
    }

    if (m === 'heapsort') {
      const presets = Object.entries(Heap.PRESETS)
        .map(([k, p]) => `<option value="${k}"${state.heapsort.preset === k ? ' selected' : ''}>${Core.escapeHtml(p.name)}</option>`)
        .join('');
      dom.toolbar.innerHTML = `
        ${toggleBtn}
        <select class="select" id="hs-preset">${presets}</select>
        <span class="toolbar-sep"></span>
        <div class="toolbar-group">
          <input class="input input-arr" id="hs-input" type="text" value="${Core.escapeHtml(state.heapsort.input)}" placeholder="14, 38, 29, 41, 65..." />
          <button class="btn btn-solid" id="hs-run">Sort</button>
          <button class="btn" id="hs-rand">Random</button>
        </div>
      `;
      bindToolbarCommon();
      bindHeapSortToolbar();
      return;
    }

    // Shared Graph toolbar (Graph & Matrix, BFS, DFS, Dijkstra, Prim, Kruskal)
    const presetOpts = [
      ...Object.entries(GM.PRESETS).map(
        ([k, p]) => `<option value="${k}"${state.graph.preset === k ? ' selected' : ''}>${Core.escapeHtml(p.name)}</option>`
      ),
      ...(state.graph.preset === 'custom' ? ['<option value="custom" selected>Custom</option>'] : []),
    ].join('');

    const ids = GM.getSortedIds(state.graph.data);
    if (ids.length && !ids.includes(state.graph.startVertex)) {
      state.graph.startVertex = ids[0];
    }
    const needsStart = m === 'bfs' || m === 'dfs' || m === 'dijkstra' || m === 'prim';
    const startSelect =
      needsStart && ids.length
        ? `<select class="select" id="g-start" title="Start vertex">${ids
            .map((id) => `<option value="${Core.escapeHtml(id)}"${state.graph.startVertex === id ? ' selected' : ''}>Start: ${Core.escapeHtml(id)}</option>`)
            .join('')}</select>`
        : '';

    dom.toolbar.innerHTML = `
      ${toggleBtn}
      <select class="select" id="g-preset">${presetOpts}</select>
      <div class="seg" id="g-dir-seg">
        <button data-dir="0" class="${!state.graph.data.directed ? 'active' : ''}">Undirected</button>
        <button data-dir="1" class="${state.graph.data.directed ? 'active' : ''}">Directed</button>
      </div>
      <span class="toolbar-sep"></span>
      <div class="seg" id="g-tool-seg">
        <button data-tool="move" class="${state.graph.tool === 'move' ? 'active' : ''}">Move</button>
        <button data-tool="add" class="${state.graph.tool === 'add' ? 'active' : ''}">+ Vertex</button>
        <button data-tool="connect" class="${state.graph.tool === 'connect' ? 'active' : ''}">Connect</button>
        <button data-tool="delete" class="${state.graph.tool === 'delete' ? 'active' : ''}">Delete</button>
      </div>
      <button class="btn" id="g-clear">Clear</button>
      ${startSelect ? `<span class="toolbar-spacer"></span>${startSelect}` : ''}
    `;
    bindToolbarCommon();
    bindGraphToolbar();
  }

  function bindToolbarCommon() {
    const tBtn = document.getElementById('toggle-sidebar-btn');
    if (tBtn) {
      tBtn.addEventListener('click', () => {
        dom.app.classList.toggle('sidebar-hidden');
        setTimeout(() => viewport.fit(false), 60);
      });
    }
  }

  function bindAvlToolbar() {
    const inp = document.getElementById('avl-input');
    const getBranch = () => {
      const idx = activeStepIdx();
      const curFrame = state.avl.frames[idx];
      if (curFrame && curFrame.state === 'valid') {
        return { branchIdx: idx, baseTree: AVL.cloneTree(curFrame.data.tree) };
      }
      const endIdx = state.avl.frames.length - 1;
      return { branchIdx: endIdx, baseTree: AVL.cloneTree(state.avl.tree) };
    };

    const runOp = (op) => {
      const nums = parseNumberList(inp.value);
      if (!nums.length) return;
      state.avl.input = inp.value;
      const { branchIdx, baseTree } = getBranch();

      let opFrames;
      if (op === 'insert' && nums.length > 1) {
        opFrames = [];
        let cur = baseTree;
        nums.forEach((k, i) => {
          const r = AVL.recordInsert(cur, k);
          cur = r.finalTree;
          opFrames.push(...(i === 0 ? r.frames : r.frames.slice(1)));
        });
        state.avl.tree = cur;
      } else {
        const k = nums[0];
        const r =
          op === 'insert'
            ? AVL.recordInsert(baseTree, k)
            : op === 'delete'
            ? AVL.recordDelete(baseTree, k, state.avl.replaceMode)
            : AVL.recordSearch(baseTree, k);
        state.avl.tree = op === 'search' ? baseTree : r.finalTree;
        opFrames = r.frames;
      }
      appendHistory(state.avl, branchIdx, opFrames, op !== 'search');
    };

    const loadPreset = (k) => {
      const p = AVL.PRESETS[k];
      state.avl.preset = k;
      state.avl.tree = p.build();
      state.avl.input = String(p.suggestedInsert);
      state.avl.frames = [AVL.snapshot(state.avl.tree, { pill: 'Ready', title: p.name, caption: p.description, state: 'valid' })];
      state.avl.idx = 0;
      renderToolbar();
      loadFrames(state.avl.frames, { fit: true });
    };
    document.getElementById('avl-preset').addEventListener('change', (e) => loadPreset(e.target.value));
    document.getElementById('avl-reset').addEventListener('click', () => loadPreset(state.avl.preset));

    document.getElementById('avl-ins').addEventListener('click', () => runOp('insert'));
    document.getElementById('avl-del').addEventListener('click', () => runOp('delete'));
    document.getElementById('avl-search').addEventListener('click', () => runOp('search'));
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') runOp('insert'); });

    dom.toolbar.querySelectorAll('[data-rep]').forEach((b) => {
      b.addEventListener('click', () => {
        state.avl.replaceMode = b.dataset.rep;
        renderToolbar();
      });
    });

    document.getElementById('avl-clear').addEventListener('click', () => {
      const { branchIdx, baseTree } = getBranch();
      if (!baseTree) return;
      state.avl.tree = null;
      const cleared = AVL.snapshot(null, { pill: 'Empty', caption: 'Tree cleared. Enter a key and click Insert.', state: 'valid' });
      appendHistory(state.avl, branchIdx, [cleared], false);
    });
  }

  function bindTree24Toolbar() {
    const inp = document.getElementById('t24-input');
    const getBranch = () => {
      const idx = activeStepIdx();
      const curFrame = state.tree24.frames[idx];
      if (curFrame && curFrame.state === 'valid') {
        return { branchIdx: idx, baseTree: Tree24.cloneTree(curFrame.data.tree) };
      }
      const endIdx = state.tree24.frames.length - 1;
      return { branchIdx: endIdx, baseTree: Tree24.cloneTree(state.tree24.tree) };
    };

    const runOp = (op) => {
      const nums = parseNumberList(inp.value);
      if (!nums.length) return;
      state.tree24.input = inp.value;
      const { branchIdx, baseTree } = getBranch();

      let opFrames;
      if (op === 'insert' && nums.length > 1) {
        opFrames = [];
        let cur = baseTree;
        nums.forEach((k, i) => {
          const r = Tree24.recordInsert(cur, k, state.tree24.promoteMode);
          cur = r.finalTree;
          opFrames.push(...(i === 0 ? r.frames : r.frames.slice(1)));
        });
        state.tree24.tree = cur;
      } else {
        const k = nums[0];
        const r =
          op === 'insert'
            ? Tree24.recordInsert(baseTree, k, state.tree24.promoteMode)
            : op === 'delete'
            ? Tree24.recordDelete(baseTree, k)
            : Tree24.recordSearch(baseTree, k);
        state.tree24.tree = op === 'search' ? baseTree : r.finalTree;
        opFrames = r.frames;
      }
      appendHistory(state.tree24, branchIdx, opFrames, op !== 'search');
    };

    const loadPreset = (k) => {
      const p = Tree24.PRESETS[k];
      state.tree24.preset = k;
      state.tree24.tree = p.build();
      state.tree24.input = String(p.suggestedInsert);
      state.tree24.frames = [Tree24.snapshot(state.tree24.tree, { pill: 'Ready', title: p.name, caption: p.description, state: 'valid' })];
      state.tree24.idx = 0;
      renderToolbar();
      loadFrames(state.tree24.frames, { fit: true });
    };
    document.getElementById('t24-preset').addEventListener('change', (e) => loadPreset(e.target.value));
    document.getElementById('t24-reset').addEventListener('click', () => loadPreset(state.tree24.preset));

    document.getElementById('t24-ins').addEventListener('click', () => runOp('insert'));
    document.getElementById('t24-del').addEventListener('click', () => runOp('delete'));
    document.getElementById('t24-search').addEventListener('click', () => runOp('search'));
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') runOp('insert'); });

    dom.toolbar.querySelectorAll('[data-promo]').forEach((b) => {
      b.addEventListener('click', () => {
        state.tree24.promoteMode = b.dataset.promo;
        renderToolbar();
      });
    });

    document.getElementById('t24-clear').addEventListener('click', () => {
      const { branchIdx, baseTree } = getBranch();
      if (!baseTree) return;
      state.tree24.tree = null;
      const cleared = Tree24.snapshot(null, { pill: 'Empty', caption: 'Tree cleared. Enter a key and click Insert.', state: 'valid' });
      appendHistory(state.tree24, branchIdx, [cleared], false);
    });
  }

  function bindHeapToolbar() {
    const inp = document.getElementById('heap-input');
    const getBranch = () => {
      const idx = activeStepIdx();
      const curFrame = state.heap.frames[idx];
      if (curFrame && curFrame.data) {
        return { branchIdx: idx, baseItems: Heap.cloneItems(curFrame.data.items) };
      }
      const endIdx = state.heap.frames.length - 1;
      return { branchIdx: endIdx, baseItems: Heap.cloneItems(state.heap.items) };
    };

    const loadPreset = (k) => {
      const p = Heap.PRESETS[k];
      state.heap.preset = k;
      state.heap.mode = p.mode;
      state.heap.items = Heap.wrapValues(p.values);
      state.heap.input = String(p.suggestedInsert);
      state.heap.frames = [Heap.snapshot(state.heap.items, { mode: state.heap.mode, pill: 'Loaded', caption: p.description })];
      state.heap.idx = 0;
      renderToolbar();
      loadFrames(state.heap.frames, { fit: true });
    };
    document.getElementById('heap-preset').addEventListener('change', (e) => loadPreset(e.target.value));
    document.getElementById('heap-reset').addEventListener('click', () => loadPreset(state.heap.preset));

    dom.toolbar.querySelectorAll('[data-hmode]').forEach((b) => {
      b.addEventListener('click', () => {
        if (b.dataset.hmode === state.heap.mode) return;
        const { branchIdx, baseItems } = getBranch();
        state.heap.mode = b.dataset.hmode;
        state.heap.items = baseItems;
        const f = Heap.snapshot(baseItems, {
          mode: state.heap.mode,
          pill: state.heap.mode + '-heap',
          caption: `Switched to ${state.heap.mode}-heap. Click Heapify to restore heap order.`,
        });
        renderToolbar();
        appendHistory(state.heap, branchIdx, [f], false);
      });
    });

    document.getElementById('heap-ins').addEventListener('click', () => {
      const nums = parseNumberList(inp.value);
      if (!nums.length) return;
      state.heap.input = inp.value;
      const { branchIdx, baseItems } = getBranch();
      if (nums.length > 1) {
        state.heap.items = Heap.wrapValues(nums);
        const f = Heap.snapshot(state.heap.items, {
          mode: state.heap.mode,
          pill: 'Loaded',
          caption: `Loaded [${nums.join(', ')}]. Click <strong>Heapify</strong> for bottom-up <code>buildHeap</code>.`,
        });
        appendHistory(state.heap, branchIdx, [f], false);
        return;
      }
      const res = Heap.recordUpHeapInsert(baseItems, nums[0], state.heap.mode);
      state.heap.items = res.finalItems;
      appendHistory(state.heap, branchIdx, res.frames, true);
    });

    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') document.getElementById('heap-ins').click(); });

    document.getElementById('heap-ext').addEventListener('click', () => {
      const { branchIdx, baseItems } = getBranch();
      const res = Heap.recordRemoveRoot(baseItems, state.heap.mode);
      state.heap.items = res.finalItems;
      appendHistory(state.heap, branchIdx, res.frames, true);
    });

    document.getElementById('heap-build').addEventListener('click', () => {
      const { branchIdx, baseItems } = getBranch();
      const res = Heap.recordBuildHeap(baseItems, state.heap.mode);
      state.heap.items = res.finalItems;
      appendHistory(state.heap, branchIdx, res.frames, true);
    });

    document.getElementById('heap-clear').addEventListener('click', () => {
      const { branchIdx, baseItems } = getBranch();
      if (!baseItems.length) return;
      state.heap.items = [];
      const cleared = Heap.snapshot([], { mode: state.heap.mode, pill: 'Empty', caption: 'Heap cleared.', state: 'valid' });
      appendHistory(state.heap, branchIdx, [cleared], false);
    });
  }

  function bindHeapSortToolbar() {
    const inp = document.getElementById('hs-input');
    const run = (nums, advance = false) => {
      if (!nums.length) return;
      state.heapsort.items = Heap.wrapValues(nums);
      state.heapsort.input = nums.join(', ');
      state.heapsort.frames = Heap.recordHeapSort(state.heapsort.items, false).frames;
      renderToolbar();
      loadFrames(state.heapsort.frames, { advanceOne: advance, fit: true });
    };

    document.getElementById('hs-preset').addEventListener('change', (e) => {
      const k = e.target.value;
      state.heapsort.preset = k;
      run(Heap.PRESETS[k].values, false);
    });
    document.getElementById('hs-run').addEventListener('click', () => run(parseNumberList(inp.value), true));
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') run(parseNumberList(inp.value), true); });
    document.getElementById('hs-rand').addEventListener('click', () => {
      run(Array.from({ length: 8 }, () => Math.floor(Math.random() * 85) + 5), false);
    });
  }

  function applyGraphToolClass() {
    dom.stage.classList.remove('tool-move', 'tool-add', 'tool-connect', 'tool-delete');
    if (GRAPH_MODULES.has(state.module)) {
      dom.stage.classList.add('tool-' + state.graph.tool);
    }
  }

  function buildGraphFrames() {
    const m = state.module;
    const g = state.graph.data;
    const ids = GM.getSortedIds(g);
    if (ids.length && !ids.includes(state.graph.startVertex)) {
      state.graph.startVertex = ids[0];
    }
    if (m === 'graph-editor') {
      const hint =
        state.graph.tool === 'move'
          ? 'Drag vertices to move · Double-click canvas to add · Click an edge to edit weight.'
          : state.graph.tool === 'add'
          ? 'Click canvas to place a vertex · Drag vertices to move · Click an edge to edit weight.'
          : state.graph.tool === 'connect'
          ? 'Drag or click two vertices to connect · Click an edge to edit weight.'
          : 'Click any vertex or edge to delete it.';
      return [
        {
          pill: 'Graph',
          caption: hint,
          state: 'valid',
          data: { algo: null, nodeState: {}, nodeBadge: {}, edgeState: {}, edgeTag: {} },
        },
      ];
    }
    if (m === 'bfs') return GA.recordBFS(g, state.graph.startVertex);
    if (m === 'dfs') return GA.recordDFS(g, state.graph.startVertex);
    if (m === 'dijkstra') return GA.recordDijkstra(g, state.graph.startVertex);
    if (m === 'prim') return GA.recordPrim(g, state.graph.startVertex);
    return GA.recordKruskal(g);
  }

  /**
   * Unified graph refresh shared across Graph & Matrix, BFS, DFS, Dijkstra, Prim, and Kruskal.
   */
  function syncGraphView(opts = {}) {
    if (opts.markCustom) state.graph.preset = 'custom';
    const ids = GM.getSortedIds(state.graph.data);
    if (ids.length && !ids.includes(state.graph.startVertex)) {
      state.graph.startVertex = ids[0];
    }
    if (opts.rebuildToolbar) renderToolbar();
    applyGraphToolClass();
    const frames = buildGraphFrames();
    loadFrames(frames, { fit: !!opts.fit });
    if (opts.syncEditor !== false && state.panelTab === 'edit') {
      renderPanelBody(frames[0], true);
    }
  }

  function bindGraphToolbar() {
    document.getElementById('g-preset').addEventListener('change', (e) => {
      const k = e.target.value;
      const p = GM.PRESETS[k];
      if (!p) return;
      state.graph.preset = k;
      state.graph.data = p.build();
      state.graph.startVertex = p.defaultStart;
      state.graph.connectSource = null;
      state.graph.edgeDraft = null;
      syncGraphView({ fit: true, rebuildToolbar: true });
    });

    dom.toolbar.querySelectorAll('#g-dir-seg button').forEach((b) => {
      b.addEventListener('click', () => {
        const nextDir = b.dataset.dir === '1';
        if (state.graph.data.directed === nextDir) return;
        GM.setDirected(state.graph.data, nextDir);
        syncGraphView({ fit: false, markCustom: true, rebuildToolbar: true });
      });
    });

    dom.toolbar.querySelectorAll('#g-tool-seg button').forEach((b) => {
      b.addEventListener('click', () => {
        state.graph.tool = b.dataset.tool;
        state.graph.connectSource = null;
        state.graph.edgeDraft = null;
        dom.toolbar.querySelectorAll('#g-tool-seg button').forEach((btn) => {
          btn.classList.toggle('active', btn.dataset.tool === state.graph.tool);
        });
        applyGraphToolClass();
        if (state.module === 'graph-editor') {
          syncGraphView({ fit: false, syncEditor: false });
        } else {
          redrawCurrent();
        }
      });
    });

    document.getElementById('g-clear').addEventListener('click', () => {
      state.graph.data = { directed: state.graph.data.directed, nodes: [], edges: [] };
      state.graph.connectSource = null;
      state.graph.edgeDraft = null;
      syncGraphView({ fit: true, markCustom: true, rebuildToolbar: true });
    });

    const startSel = document.getElementById('g-start');
    if (startSel) {
      startSel.addEventListener('change', () => {
        state.graph.startVertex = startSel.value;
        syncGraphView({ fit: false, syncEditor: false });
      });
    }
  }

  // =========================================================================
  // Right Panel (Graphs Only: Trace, Matrix & List, and Shared Edge Editor)
  // =========================================================================
  function renderPanelTabs() {
    const tabs = PANEL_TABS[state.module];
    if (!tabs) {
      dom.panelTabs.innerHTML = '';
      dom.panelBody.innerHTML = '';
      return;
    }
    if (!tabs.some((t) => t.id === state.panelTab)) {
      state.panelTab = tabs[0].id;
    }
    dom.panelTabs.innerHTML = tabs
      .map(
        (t) =>
          `<button class="panel-tab${state.panelTab === t.id ? ' active' : ''}" data-tab="${t.id}">${Core.escapeHtml(
            t.label
          )}</button>`
      )
      .join('');
    dom.panelTabs.querySelectorAll('.panel-tab').forEach((b) => {
      b.addEventListener('click', () => {
        state.panelTab = b.dataset.tab;
        renderPanelTabs();
        renderPanelBody(stepper.frames[stepper.currentIndex], true);
      });
    });
  }

  function wireGraphHover() {
    const clear = () => {
      if (state.graph.hoverNode !== null || state.graph.hoverEdge !== null) {
        state.graph.hoverNode = null;
        state.graph.hoverEdge = null;
        redrawCurrent();
      }
    };
    dom.panelBody.querySelectorAll('[data-node-id]').forEach((el) => {
      el.addEventListener('mouseenter', () => {
        state.graph.hoverNode = el.dataset.nodeId;
        state.graph.hoverEdge = null;
        redrawCurrent();
      });
      el.addEventListener('mouseleave', clear);
    });
    dom.panelBody.querySelectorAll('[data-edge-id]').forEach((el) => {
      el.addEventListener('mouseenter', () => {
        state.graph.hoverEdge = el.dataset.edgeId;
        state.graph.hoverNode = null;
        redrawCurrent();
      });
      el.addEventListener('mouseleave', clear);
    });
  }

  function renderPanelBody(frame, forceEditSync = false) {
    if (!GRAPH_MODULES.has(state.module)) return;
    const g = state.graph.data;
    const tab = state.panelTab;
    const frameHi = {
      activeNode: frame?.data?.activeNode || null,
      activeEdge: frame?.data?.activeEdge?.key || null,
      invalidEdge: frame?.data?.invalidEdge || null,
      edgeClass: frame?.data?.edgeTag || {},
    };

    if (tab === 'edit') {
      const existingTa = document.getElementById('g-edge-text');
      if (existingTa) {
        if (forceEditSync && document.activeElement !== existingTa) {
          existingTa.value = GM.serializeEdgeList(g);
          const errEl = document.getElementById('g-edge-err');
          if (errEl) errEl.textContent = '';
        }
        return;
      }

      dom.panelBody.innerHTML = `
        <div class="sec">
          <div class="sec-head"><span>Edge List</span><span class="mono">u v [weight]</span></div>
          <textarea class="edge-editor" id="g-edge-text" spellcheck="false" placeholder="A B 4&#10;B C 2&#10;C A 5"></textarea>
          <div class="edge-editor-actions">
            <button class="btn btn-solid" id="g-edge-apply">Apply</button>
            <button class="btn" id="g-edge-arrange" title="Arrange vertices in a circle">Arrange</button>
          </div>
          <div class="edge-editor-err" id="g-edge-err"></div>
          <div class="edge-editor-hint">One edge per line (e.g. <code>A B 4</code> or <code>B A -3</code>). Omit weight for <code>1</code>, or list a lone vertex like <code>H</code>.</div>
        </div>`;

      const ta = document.getElementById('g-edge-text');
      const errEl = document.getElementById('g-edge-err');
      ta.value = GM.serializeEdgeList(g);

      const applyText = () => {
        const res = GM.parseEdgeList(ta.value, state.graph.data);
        if (res.error) {
          errEl.textContent = res.error;
          return;
        }
        errEl.textContent = '';
        state.graph.data = res.graph;
        state.graph.connectSource = null;
        state.graph.edgeDraft = null;
        syncGraphView({ fit: res.relayout, markCustom: true, rebuildToolbar: true, syncEditor: false });
      };

      document.getElementById('g-edge-apply').addEventListener('click', applyText);
      ta.addEventListener('keydown', (e) => {
        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
          e.preventDefault();
          applyText();
        }
      });
      document.getElementById('g-edge-arrange').addEventListener('click', () => {
        if (!state.graph.data.nodes.length) return;
        GM.layoutCircle(state.graph.data);
        viewport.setBounds(GM.computeGraphBounds(state.graph.data), true);
        redrawCurrent();
      });
      return;
    }

    if (tab === 'both') {
      dom.panelBody.innerHTML = `
        <div class="sec">
          <div class="sec-head"><span>Adjacency Matrix</span><span class="mono">O(n²)</span></div>
          ${GM.renderAdjMatrixHtml(g, frameHi, false)}
        </div>
        <div class="sec">
          <div class="sec-head"><span>Adjacency List</span><span class="mono">O(n + m)</span></div>
          ${GM.renderAdjListHtml(g, frameHi)}
        </div>`;
      wireGraphHover();
      return;
    }

    const m = state.module;
    const aux = frame?.data?.aux || {};

    if (m === 'bfs') {
      const q = (aux.queue || []).length
        ? aux.queue.map((v, i) => `<span class="tok${i === 0 ? ' hi' : ''}">${Core.escapeHtml(v)}</span>`).join('')
        : '<span class="tok">∅</span>';
      const lvls = (aux.levels || [])
        .map((L, i) => `<div class="adj-row"><span class="adj-v">L${i}</span><span>{ ${L.join(', ')} }</span></div>`)
        .join('');
      dom.panelBody.innerHTML = `
        <div class="sec"><div class="sec-head"><span>Queue</span></div><div class="tokens">${q}</div></div>
        <div class="sec"><div class="sec-head"><span>Levels</span></div><div class="adj-list">${lvls || '<span style="color:var(--ink-muted)">—</span>'}</div></div>`;
      return;
    }

    if (m === 'dfs') {
      const stk = [...(aux.stack || [])].reverse();
      const s = stk.length
        ? stk.map((v, i) => `<span class="tok${i === 0 ? ' hi' : ''}">${Core.escapeHtml(v)}</span>`).join('')
        : '<span class="tok">∅</span>';
      const ord = (aux.visitOrder || []).join('  ');
      dom.panelBody.innerHTML = `
        <div class="sec"><div class="sec-head"><span>Call Stack</span></div><div class="tokens">${s}</div></div>
        <div class="sec"><div class="sec-head"><span>Visit Order</span></div><div class="mono" style="font-size:12px;">${Core.escapeHtml(ord || '—')}</div></div>`;
      return;
    }

    if (m === 'dijkstra') {
      const ids = aux.ids || [];
      const rows = aux.tableRows || [];
      const pq = (aux.pq || []).length
        ? aux.pq.map((it, i) => `<span class="tok${i === 0 && it.d < Infinity ? ' hi' : ''}">${it.id}:${it.d === Infinity ? '∞' : it.d}</span>`).join('')
        : '<span class="tok ok">done</span>';

      let tbl = '<div style="overflow-x:auto;"><table class="tbl"><thead><tr><th>#</th><th>Pop</th>';
      ids.forEach((id) => (tbl += `<th>${Core.escapeHtml(id)}</th>`));
      tbl += '</tr></thead><tbody>';
      rows.forEach((r, ri) => {
        tbl += `<tr class="${ri === rows.length - 1 ? 'cur' : ''}"><td>${r.step}</td><td><strong>${r.popped}</strong></td>`;
        ids.forEach((id) => {
          const val = r.dists[id] === Infinity ? '∞' : r.dists[id];
          const cls = r.settledAtStep === id ? 'settled' : r.updatedKeys.includes(id) ? 'updated' : '';
          tbl += `<td class="${cls}">${val}</td>`;
        });
        tbl += '</tr>';
      });
      tbl += '</tbody></table></div>';

      dom.panelBody.innerHTML = `
        <div class="sec"><div class="sec-head"><span>Priority Queue</span><span class="mono">SPT = ${aux.sptWeight || 0}</span></div><div class="tokens">${pq}</div></div>
        <div class="sec"><div class="sec-head"><span>Distances</span></div>${tbl}</div>`;
      return;
    }

    if (m === 'prim') {
      const pq = (aux.pq || []).length
        ? aux.pq.map((it, i) => `<span class="tok${i === 0 && it.d < Infinity ? ' hi' : ''}">${it.id}:${it.d === Infinity ? '∞' : it.d}</span>`).join('')
        : '<span class="tok ok">done</span>';
      const mst = (aux.mstEdges || []).length
        ? aux.mstEdges.map((e) => `<span class="tok ok">(${e.u},${e.v})=${e.w}</span>`).join('')
        : '<span class="tok">—</span>';
      dom.panelBody.innerHTML = `
        <div class="sec"><div class="sec-head"><span>Priority Queue</span><span class="mono">weight ${aux.totalWeight || 0}</span></div><div class="tokens">${pq}</div></div>
        <div class="sec"><div class="sec-head"><span>MST Edges</span></div><div class="tokens">${mst}</div></div>`;
      return;
    }

    if (m === 'kruskal') {
      const comps = (aux.components || [])
        .map((c) => `<span class="tok" style="border-color:${c.color};color:${c.color};">{${c.members.join(',')}}</span>`)
        .join('');
      const edges = (aux.sortedEdges || [])
        .map((e, i) => {
          const cls = e.status === 'accepted' ? 'acc' : e.status === 'rejected' ? 'rej' : i === aux.cursorIdx ? 'cur' : '';
          return `<div class="eq-row ${cls}"><span>(${e.u}, ${e.v})</span><span>${e.w}</span></div>`;
        })
        .join('');
      dom.panelBody.innerHTML = `
        <div class="sec"><div class="sec-head"><span>Disjoint Sets</span><span class="mono">weight ${aux.totalWeight || 0}</span></div><div class="tokens">${comps}</div></div>
        <div class="sec"><div class="sec-head"><span>Sorted Edges</span></div><div class="edge-queue">${edges}</div></div>`;
      return;
    }
  }

  // =========================================================================
  // Graph Canvas Interactions (Drag, Connect, Add Vertex, Edit Edge Weight)
  // =========================================================================
  function openEdgePopover(u, v, weight, clientX = null, clientY = null) {
    state.graph.popoverEdge = { u, v };
    dom.edgePopLabel.textContent = state.graph.data.directed ? `${u}→${v}` : `${u}—${v}`;
    dom.edgePopWeight.value = String(weight);
    const rect = dom.stage.getBoundingClientRect();
    let left = rect.width - 245;
    let top = 14;
    if (clientX !== null && clientY !== null) {
      left = Core.clamp(clientX - rect.left - 80, 12, rect.width - 245);
      top = Core.clamp(clientY - rect.top - 48, 12, rect.height - 52);
    }
    dom.edgePopover.style.left = `${left}px`;
    dom.edgePopover.style.top = `${top}px`;
    dom.edgePopover.classList.add('open');
    dom.edgePopWeight.focus();
    dom.edgePopWeight.select();
  }

  function closeEdgePopover() {
    dom.edgePopover.classList.remove('open');
    state.graph.popoverEdge = null;
  }

  dom.edgePopSave.addEventListener('click', () => {
    if (!state.graph.popoverEdge) return;
    const { u, v } = state.graph.popoverEdge;
    const w = Number(dom.edgePopWeight.value);
    if (!Number.isFinite(w)) return;
    GM.setEdge(state.graph.data, u, v, w);
    closeEdgePopover();
    syncGraphView({ fit: false, markCustom: true, rebuildToolbar: true });
  });
  dom.edgePopWeight.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') dom.edgePopSave.click();
    if (e.key === 'Escape') closeEdgePopover();
  });
  dom.edgePopDel.addEventListener('click', () => {
    if (!state.graph.popoverEdge) return;
    const { u, v } = state.graph.popoverEdge;
    GM.removeEdge(state.graph.data, u, v);
    closeEdgePopover();
    syncGraphView({ fit: false, markCustom: true, rebuildToolbar: true });
  });
  dom.edgePopClose.addEventListener('click', closeEdgePopover);

  dom.stageSvg.addEventListener('pointerdown', (e) => {
    if (!GRAPH_MODULES.has(state.module)) return;
    if (e.button !== 0) return;
    closeEdgePopover();
    const nodeEl = e.target.closest('.graph-node-hit');
    const edgeEl = e.target.closest('.graph-edge-hit');

    if (state.graph.tool === 'delete') {
      if (nodeEl) {
        e.stopPropagation();
        GM.removeNode(state.graph.data, nodeEl.dataset.nodeId);
        syncGraphView({ fit: false, markCustom: true, rebuildToolbar: true });
        return;
      }
      if (edgeEl) {
        e.stopPropagation();
        GM.removeEdge(state.graph.data, edgeEl.dataset.edgeU, edgeEl.dataset.edgeV);
        syncGraphView({ fit: false, markCustom: true, rebuildToolbar: true });
        return;
      }
    }

    if (state.graph.tool === 'add' && !nodeEl && !edgeEl) {
      const pt = viewport.screenToWorld(e.clientX, e.clientY);
      GM.addNode(state.graph.data, pt.x, pt.y);
      syncGraphView({ fit: false, markCustom: true, rebuildToolbar: true });
      return;
    }

    if (nodeEl) {
      e.stopPropagation();
      const id = nodeEl.dataset.nodeId;
      if (state.graph.tool === 'connect' || e.shiftKey) {
        if (state.graph.connectSource && state.graph.connectSource !== id) {
          const fromId = state.graph.connectSource;
          state.graph.connectSource = null;
          state.graph.edgeDraft = null;
          const existing = GM.findEdge(state.graph.data, fromId, id);
          const w = existing ? existing.w : 1;
          GM.setEdge(state.graph.data, fromId, id, w);
          syncGraphView({ fit: false, markCustom: true, rebuildToolbar: true });
          openEdgePopover(fromId, id, w, e.clientX, e.clientY);
          return;
        }
        const pt = viewport.screenToWorld(e.clientX, e.clientY);
        state.graph.connectSource = id;
        state.graph.edgeDraft = { fromId: id, x: pt.x, y: pt.y, startX: e.clientX, startY: e.clientY };
        dom.stageSvg.setPointerCapture(e.pointerId);
        redrawCurrent();
        return;
      }
      state.graph.draggingNodeId = id;
      dom.stageSvg.setPointerCapture(e.pointerId);
      return;
    }

    if (state.graph.connectSource) {
      state.graph.connectSource = null;
      redrawCurrent();
    }

    if (edgeEl) {
      e.stopPropagation();
      const u = edgeEl.dataset.edgeU;
      const v = edgeEl.dataset.edgeV;
      const found = GM.findEdge(state.graph.data, u, v);
      if (found) openEdgePopover(u, v, found.w, e.clientX, e.clientY);
    }
  });

  dom.stageSvg.addEventListener('pointermove', (e) => {
    if (!GRAPH_MODULES.has(state.module)) return;
    if (state.graph.draggingNodeId) {
      const pt = viewport.screenToWorld(e.clientX, e.clientY);
      const nd = state.graph.data.nodes.find((n) => n.id === state.graph.draggingNodeId);
      if (nd) {
        nd.x = Math.round(pt.x);
        nd.y = Math.round(pt.y);
        redrawCurrent();
      }
      return;
    }
    if (state.graph.edgeDraft) {
      const pt = viewport.screenToWorld(e.clientX, e.clientY);
      state.graph.edgeDraft.x = pt.x;
      state.graph.edgeDraft.y = pt.y;
      redrawCurrent();
    }
  });

  dom.stageSvg.addEventListener('pointerup', (e) => {
    if (state.graph.draggingNodeId) {
      state.graph.draggingNodeId = null;
      viewport._contentBounds = GM.computeGraphBounds(state.graph.data);
      return;
    }
    if (state.graph.edgeDraft) {
      const draft = state.graph.edgeDraft;
      const fromId = draft.fromId;
      state.graph.edgeDraft = null;
      const movedPx = Math.hypot(e.clientX - draft.startX, e.clientY - draft.startY);
      if (movedPx < 8) {
        // Click-to-connect mode: keep source selected for second vertex click
        redrawCurrent();
        return;
      }
      state.graph.connectSource = null;
      const pt = viewport.screenToWorld(e.clientX, e.clientY);
      const target = state.graph.data.nodes.find((n) => n.id !== fromId && Math.hypot(n.x - pt.x, n.y - pt.y) <= 30);
      if (target) {
        const existing = GM.findEdge(state.graph.data, fromId, target.id);
        const w = existing ? existing.w : 1;
        GM.setEdge(state.graph.data, fromId, target.id, w);
        syncGraphView({ fit: false, markCustom: true, rebuildToolbar: true });
        openEdgePopover(fromId, target.id, w, e.clientX, e.clientY);
      } else {
        redrawCurrent();
      }
    }
  });

  dom.stageSvg.addEventListener('dblclick', (e) => {
    if (!GRAPH_MODULES.has(state.module)) return;
    if (state.graph.tool === 'add' || state.graph.tool === 'delete') return;
    if (e.target.closest('.graph-node-hit') || e.target.closest('.graph-edge-hit')) return;
    const pt = viewport.screenToWorld(e.clientX, e.clientY);
    GM.addNode(state.graph.data, pt.x, pt.y);
    syncGraphView({ fit: false, markCustom: true, rebuildToolbar: true });
  });

  // =========================================================================
  // Module Switching & Global Controls
  // =========================================================================
  function switchModule(mod) {
    cancelPendingAdvance();
    stepper.stop();
    closeEdgePopover();
    state.graph.connectSource = null;
    state.graph.edgeDraft = null;
    state.module = mod;

    dom.sidebarNav.querySelectorAll('.nav-item').forEach((b) => {
      b.classList.toggle('active', b.dataset.module === mod);
    });

    const hasPanel = GRAPH_MODULES.has(mod);
    dom.app.classList.toggle('has-panel', hasPanel);

    if (hasPanel && state.panelTab !== 'edit') {
      state.panelTab = PANEL_TABS[mod][0].id;
    }

    renderToolbar();
    renderPanelTabs();
    applyGraphToolClass();

    if (mod === 'avl') {
      loadFrames(state.avl.frames, { startIndex: state.avl.idx, fit: true });
    } else if (mod === 'tree24') {
      loadFrames(state.tree24.frames, { startIndex: state.tree24.idx, fit: true });
    } else if (mod === 'heap') {
      loadFrames(state.heap.frames, { startIndex: state.heap.idx, fit: true });
    } else if (mod === 'heapsort') {
      loadFrames(state.heapsort.frames, { startIndex: state.heapsort.idx, fit: true });
    } else {
      syncGraphView({ fit: true });
    }
  }

  dom.sidebarNav.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', () => switchModule(btn.dataset.module));
  });

  // Theme toggle (follows system prefers-color-scheme until manually overridden)
  const darkMedia = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  function getSavedTheme() {
    try {
      const v = localStorage.getItem('algo-studio-theme');
      return v === 'dark' || v === 'light' ? v : null;
    } catch {
      return null;
    }
  }
  function isDarkTheme() {
    const saved = getSavedTheme();
    if (saved) return saved === 'dark';
    return !!(darkMedia && darkMedia.matches);
  }
  function syncThemeBtn() {
    dom.themeBtn.textContent = isDarkTheme() ? 'Light' : 'Dark';
  }
  syncThemeBtn();
  if (darkMedia && darkMedia.addEventListener) {
    darkMedia.addEventListener('change', () => {
      if (!getSavedTheme()) syncThemeBtn();
    });
  }
  dom.themeBtn.addEventListener('click', () => {
    const next = isDarkTheme() ? 'light' : 'dark';
    const sys = darkMedia && darkMedia.matches ? 'dark' : 'light';
    if (next === sys) {
      document.documentElement.removeAttribute('data-theme');
      try { localStorage.removeItem('algo-studio-theme'); } catch {}
    } else {
      document.documentElement.setAttribute('data-theme', next);
      try { localStorage.setItem('algo-studio-theme', next); } catch {}
    }
    syncThemeBtn();
  });

  dom.zoomInBtn.addEventListener('click', () => viewport.zoomCenter(1.18));
  dom.zoomOutBtn.addEventListener('click', () => viewport.zoomCenter(1 / 1.18));
  dom.zoomFitBtn.addEventListener('click', () => viewport.fit(true));

  dom.btnPrev.addEventListener('click', () => stepper.stepPrev());
  dom.btnNext.addEventListener('click', () => stepper.stepNext());

  document.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      stepper.stepNext();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      stepper.stepPrev();
    } else if (e.key === 'f' || e.key === 'F') {
      viewport.fit(true);
    }
  });

  window.addEventListener('resize', () => {
    if (!viewport.userTransformed) viewport.fit(false);
  });

  function parseNumberList(raw) {
    return String(raw || '')
      .split(/[\s,]+/)
      .map((s) => s.trim())
      .filter((s) => s !== '')
      .map((s) => Number(s))
      .filter((n) => Number.isInteger(n));
  }

  switchModule('avl');
})(window);
