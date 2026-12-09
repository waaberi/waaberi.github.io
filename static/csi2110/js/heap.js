(function (root) {
  'use strict';

  const NS = (root.AlgoStudio = root.AlgoStudio || {});
  const Core = NS.Core || (typeof require !== 'undefined' ? require('./core.js') : null);

  let _uid = 1;
  function wrapValues(nums) {
    // Detect duplicates to optionally tag subscript letters (great for HeapSort stability!)
    const counts = {};
    nums.forEach((v) => (counts[v] = (counts[v] || 0) + 1));
    const seen = {};
    const subs = 'abcdefghijklmnopqrstuvwxyz';
    return nums.map((val) => {
      let tag = '';
      if (counts[val] > 1) {
        const idx = seen[val] || 0;
        seen[val] = idx + 1;
        tag = subs[idx % subs.length];
      }
      return { id: 'hp_' + _uid++, val, tag };
    });
  }

  function cloneItems(items) {
    return items.map((it) => ({ ...it }));
  }

  function better(a, b, mode) {
    return mode === 'max' ? a > b : a < b;
  }

  function findViolations(items, heapSize, mode) {
    const violations = []; // array of [parentIdx, childIdx]
    for (let i = 1; i < heapSize; i++) {
      const p = Math.floor((i - 1) / 2);
      if (better(items[i].val, items[p].val, mode)) {
        violations.push([p, i]);
      }
    }
    return violations;
  }

  const PRESETS = {
    problem41: {
      name: 'Problem 4.1 (Max-Heap / HeapSort)',
      mode: 'max',
      values: [14, 38, 29, 41, 65, 52, 19, 70],
      alreadyHeap: false,
      suggestedInsert: 68,
      description: 'Run bottom-up buildHeap (i = 3 down to 0), then Insert 68 or run HeapSort.',
    },
    problem43: {
      name: 'Problem 4.3 (Min-Heap)',
      mode: 'min',
      values: [12, 28, 19, 45, 53, 31, 60, 74],
      alreadyHeap: true,
      suggestedInsert: 22,
      description: 'Valid Min-Heap. Try Insert 22 (upHeap) or removeMin (downHeap).',
    },
  };

  function snapshot(items, opts) {
    const mode = opts.mode || 'max';
    const heapSize = opts.heapSize !== undefined ? opts.heapSize : items.length;
    const violations = findViolations(items, heapSize, mode);
    const defaultState = violations.length > 0 ? 'invalid' : 'valid';
    const heapLabel = mode === 'max' ? 'MAX-HEAP' : 'MIN-HEAP';

    return {
      pill: opts.pill || 'Step',
      title: opts.title || '',
      caption: opts.caption || '',
      state: opts.state || defaultState,
      badgeText:
        opts.badgeText ||
        (violations.length > 0
          ? `HEAP ORDER VIOLATED (${violations.length} edge${violations.length > 1 ? 's' : ''})`
          : `VALID ${heapLabel}`),
      data: {
        items: cloneItems(items),
        heapSize,
        mode,
        violations,
        nodeHi: opts.nodeHi || {}, // { [idx]: 'active' | 'invalid' | 'amber' | 'valid' | 'muted' }
        compareEdge: opts.compareEdge || null, // [idxA, idxB]
        swapPair: opts.swapPair || null, // [idxA, idxB]
        extracted: opts.extracted || null, // { id, val, tag }
        phase: opts.phase || null,
        activeRoot: opts.activeRoot !== undefined ? opts.activeRoot : null,
        swapCount: opts.swapCount || 0,
        compCount: opts.compCount || 0,
        note: opts.note || '',
      },
    };
  }

  function recordUpHeapInsert(startItems, val, mode = 'max') {
    const frames = [];
    const items = cloneItems(startItems);
    const cmpWord = mode === 'max' ? '>' : '<';
    let swaps = 0;
    let comps = 0;

    frames.push(
      snapshot(items, {
        mode,
        pill: 'Start',
        title: `Start — Insert ${val} into ${mode === 'max' ? 'Max' : 'Min'}-Heap`,
        caption: `Append <strong>${val}</strong> at the next complete-tree slot (index <code>${items.length}</code>), then bubble up via <code>upHeap</code> while heap order is violated.`,
        state: findViolations(items, items.length, mode).length ? 'invalid' : 'valid',
      })
    );

    const newItem = { id: 'hp_' + _uid++, val, tag: '' };
    items.push(newItem);
    let i = items.length - 1;

    const initViols = findViolations(items, items.length, mode);
    const pInit = i > 0 ? Math.floor((i - 1) / 2) : -1;
    const initBroken = pInit >= 0 && better(items[i].val, items[pInit].val, mode);

    frames.push(
      snapshot(items, {
        mode,
        pill: `Append [${i}]`,
        title: initBroken
          ? `Appended ${val} at [${i}] — Heap Order Violated!`
          : `Appended ${val} at [${i}] — Heap Order Satisfied!`,
        caption:
          pInit < 0
            ? `<strong>${val}</strong> is now the root at index <code>0</code>.`
            : initBroken
            ? `<strong>Invalid state:</strong> Placed <strong>${val}</strong> at index <code>${i}</code>. Its parent <code>A[${pInit}] = ${items[pInit].val}</code> violates ${mode}-heap order (<code>${val} ${cmpWord} ${items[pInit].val}</code>)!`
            : `Placed <strong>${val}</strong> at index <code>${i}</code>. Parent <code>A[${pInit}] = ${items[pInit].val}</code> already satisfies ${mode}-heap order — no swaps needed!`,
        state: initBroken || initViols.length ? 'invalid' : 'valid',
        nodeHi: initBroken ? { [i]: 'invalid', [pInit]: 'amber' } : { [i]: 'valid' },
        compareEdge: pInit >= 0 ? [pInit, i] : null,
        swapCount: swaps,
        compCount: comps,
      })
    );

    while (i > 0) {
      const p = Math.floor((i - 1) / 2);
      comps++;
      if (!better(items[i].val, items[p].val, mode)) {
        frames.push(
          snapshot(items, {
            mode,
            pill: 'Stop',
            title: `Check Parent [${p}] (${items[p].val}) — Stop!`,
            caption: `<code>parent(${i}) = ${p}</code> has value <strong>${items[p].val}</strong>, which already dominates <strong>${items[i].val}</strong>. <strong>${val}</strong> settles at final index <code>${i}</code>!`,
            state: 'valid',
            nodeHi: { [i]: 'valid', [p]: 'active' },
            compareEdge: [p, i],
            swapCount: swaps,
            compCount: comps,
          })
        );
        break;
      }

      // Swap i and p
      const tmp = items[i];
      items[i] = items[p];
      items[p] = tmp;
      swaps++;
      const prevI = i;
      i = p;

      const nextP = i > 0 ? Math.floor((i - 1) / 2) : -1;
      const stillBroken = nextP >= 0 && better(items[i].val, items[nextP].val, mode);

      frames.push(
        snapshot(items, {
          mode,
          pill: `Swap [${prevI}]↔[${i}]`,
          title: stillBroken
            ? `Swapped ${val} Up to [${i}] — Still Violates Parent [${nextP}]!`
            : `Swapped ${val} Up to [${i}] — Heap Order Restored`,
          caption: stillBroken
            ? `Swapped indices <code>${prevI} ↔ ${i}</code>. Now check <code>parent(${i}) = ${nextP}</code>: <strong>${items[i].val} ${cmpWord} ${items[nextP].val}</strong> — still invalid, keep bubbling up!`
            : i === 0
            ? `Swapped indices <code>${prevI} ↔ 0</code>. <strong>${val}</strong> reached the root! Heap is valid.`
            : `Swapped indices <code>${prevI} ↔ ${i}</code>. Next parent <code>A[${nextP}] = ${items[nextP].val}</code> satisfies ${mode}-heap order — <strong>${val}</strong> finishes at index <code>${i}</code>!`,
          state: stillBroken ? 'invalid' : 'valid',
          nodeHi: stillBroken
            ? { [i]: 'invalid', [nextP]: 'amber', [prevI]: 'active' }
            : { [i]: 'valid', [prevI]: 'active' },
          swapPair: [prevI, i],
          compareEdge: stillBroken ? [nextP, i] : null,
          swapCount: swaps,
          compCount: comps,
        })
      );
    }

    return { frames, finalItems: cloneItems(items) };
  }

  function runDownHeapFrames(items, startIdx, heapSize, mode, frames, counters, context = {}) {
    let i = startIdx;
    const cmpWord = mode === 'max' ? '>' : '<';
    const bestWord = mode === 'max' ? 'larger' : 'smaller';
    const prefix = context.prefix || '';

    while (true) {
      const l = 2 * i + 1;
      const r = 2 * i + 2;
      if (l >= heapSize) break;

      let chosen = l;
      counters.comps++;
      if (r < heapSize) {
        counters.comps++;
        if (better(items[r].val, items[l].val, mode)) {
          chosen = r;
        }
      }

      if (better(items[chosen].val, items[i].val, mode)) {
        // Explicit comparison / violation pause before swap
        if (!context.skipPreCheckForRoot || i !== startIdx) {
          frames.push(
            snapshot(items, {
              mode,
              heapSize,
              pill: `${prefix}Check [${i}]`,
              title: `${prefix}Violation at [${i}]: ${items[chosen].val} ${cmpWord} ${items[i].val}`,
              caption:
                r < heapSize
                  ? `Compare children of <code>[${i}]</code> (${items[i].val}): left <code>[${l}]=${items[l].val}</code> vs right <code>[${r}]=${items[r].val}</code>. The ${bestWord} child is <strong>[${chosen}]=${items[chosen].val}</strong>, which violates ${mode}-heap order → swap!`
                  : `Node <code>[${i}]</code> (${items[i].val}) has one child <code>[${l}]=${items[l].val}</code> with <code>${items[l].val} ${cmpWord} ${items[i].val}</code> → swap!`,
              state: 'invalid',
              badgeText: `HEAP VIOLATION AT [${i}] ↔ [${chosen}]`,
              nodeHi: { [i]: 'invalid', [chosen]: 'amber', ...(r < heapSize ? { [chosen === l ? r : l]: 'active' } : {}) },
              compareEdge: [i, chosen],
              phase: context.phase,
              activeRoot: context.activeRoot,
              extracted: context.extracted,
              swapCount: counters.swaps,
              compCount: counters.comps,
            })
          );
        }

        // Swap i and chosen
        const tmp = items[i];
        items[i] = items[chosen];
        items[chosen] = tmp;
        counters.swaps++;

        const prevI = i;
        i = chosen;
        const violsAfter = findViolations(items, heapSize, mode);
        const subBroken =
          (2 * i + 1 < heapSize && better(items[2 * i + 1].val, items[i].val, mode)) ||
          (2 * i + 2 < heapSize && better(items[2 * i + 2].val, items[i].val, mode));

        frames.push(
          snapshot(items, {
            mode,
            heapSize,
            pill: `${prefix}Swap [${prevI}]↔[${i}]`,
            title: subBroken
              ? `${prefix}Swapped [${prevI}] ↔ [${i}] — Still Sinking!`
              : `${prefix}Swapped [${prevI}] ↔ [${i}] — Subtree Valid`,
            caption: subBroken
              ? `Moved <strong>${items[prevI].val}</strong> up to <code>[${prevI}]</code> and <strong>${items[i].val}</strong> down to <code>[${i}]</code>. Still violates heap order below <code>[${i}]</code> — continue <code>downHeap</code>!`
              : `Moved <strong>${items[prevI].val}</strong> up to <code>[${prevI}]</code> and <strong>${items[i].val}</strong> settled at <code>[${i}]</code>.`,
            state: subBroken || violsAfter.length > 0 ? 'invalid' : 'valid',
            nodeHi: { [prevI]: 'valid', [i]: subBroken ? 'invalid' : 'active' },
            swapPair: [prevI, i],
            phase: context.phase,
            activeRoot: context.activeRoot,
            extracted: context.extracted,
            swapCount: counters.swaps,
            compCount: counters.comps,
          })
        );
      } else {
        break;
      }
    }
  }

  function recordRemoveRoot(startItems, mode = 'max') {
    const frames = [];
    const items = cloneItems(startItems);
    const opName = mode === 'max' ? 'removeMax()' : 'removeMin()';

    if (items.length === 0) {
      frames.push(snapshot([], { mode, pill: 'Empty', title: 'Heap is empty', caption: 'Nothing to extract.', state: 'valid' }));
      return { frames, finalItems: [] };
    }

    frames.push(
      snapshot(items, {
        mode,
        pill: 'Start',
        title: `Start — ${opName}`,
        caption: `Extract root <strong>A[0] = ${items[0].val}</strong> by replacing it with the last leaf <strong>A[${items.length - 1}] = ${
          items[items.length - 1].val
        }</strong> to preserve completeness, then run <code>downHeap(0)</code>.`,
        state: 'valid',
        nodeHi: { 0: 'amber', [items.length - 1]: 'active' },
      })
    );

    const extracted = items[0];
    if (items.length === 1) {
      frames.push(
        snapshot([], {
          mode,
          pill: 'Extracted',
          title: `Removed ${extracted.val} — Heap is Now Empty`,
          caption: `Extracted the only element <strong>${extracted.val}</strong>.`,
          state: 'valid',
          extracted,
        })
      );
      return { frames, finalItems: [] };
    }

    const last = items.pop();
    items[0] = last;
    const counters = { swaps: 1, comps: 0 };
    const viols = findViolations(items, items.length, mode);

    frames.push(
      snapshot(items, {
        mode,
        pill: 'Replace Root',
        title: viols.length
          ? `Extracted ${extracted.val}; Moved ${last.val} to Root — Violates Heap Order!`
          : `Extracted ${extracted.val}; Moved ${last.val} to Root — Already Valid!`,
        caption: viols.length
          ? `<strong>Invalid state!</strong> Replaced root with last leaf <strong>${last.val}</strong> so the tree stays complete, but <code>A[0] = ${last.val}</code> breaks ${mode}-heap order! Next: sink down via <code>downHeap(0)</code>.`
          : `Replaced root with <strong>${last.val}</strong> and heap order already holds!`,
        state: viols.length ? 'invalid' : 'valid',
        nodeHi: { 0: viols.length ? 'invalid' : 'valid' },
        extracted,
        swapCount: counters.swaps,
        compCount: counters.comps,
      })
    );

    runDownHeapFrames(items, 0, items.length, mode, frames, counters, { extracted, skipPreCheckForRoot: false });

    if (frames[frames.length - 1].state !== 'valid') {
      frames.push(
        snapshot(items, {
          mode,
          pill: 'Done',
          title: `${opName} Complete — Returned ${extracted.val}`,
          caption: `Heap order restored across all ${items.length} elements.`,
          state: 'valid',
          extracted,
          swapCount: counters.swaps,
          compCount: counters.comps,
        })
      );
    }

    return { frames, finalItems: cloneItems(items) };
  }

  function recordBuildHeap(startItems, mode = 'max') {
    const frames = [];
    const items = cloneItems(startItems);
    const n = items.length;
    const counters = { swaps: 0, comps: 0 };
    const lastInternal = Math.floor(n / 2) - 1;

    const leafHi = {};
    for (let k = lastInternal + 1; k < n; k++) leafHi[k] = 'muted';

    const initViols = findViolations(items, n, mode);
    frames.push(
      snapshot(items, {
        mode,
        pill: 'Unordered Input',
        title: `Bottom-Up buildHeap (${mode === 'max' ? 'Max' : 'Min'}-Heap) — O(n)`,
        caption: `Start with <code>n = ${n}</code> elements. Leaves <code>[${lastInternal + 1}..${
          n - 1
        }]</code> are already valid 1-node heaps! Run <code>downHeap(i)</code> bottom-up from <strong>i = ${lastInternal} down to 0</strong>.`,
        state: initViols.length ? 'invalid' : 'valid',
        badgeText: initViols.length ? `UNORDERED ARRAY — ${initViols.length} VIOLATIONS` : 'ALREADY A VALID HEAP',
        nodeHi: leafHi,
        phase: 'Phase 1: Bottom-Up buildHeap',
      })
    );

    for (let i = lastInternal; i >= 0; i--) {
      const preSwaps = counters.swaps;
      runDownHeapFrames(items, i, n, mode, frames, counters, {
        prefix: `i=${i}: `,
        phase: `buildHeap: i = ${i}`,
        activeRoot: i,
      });

      if (counters.swaps === preSwaps) {
        const remainViols = findViolations(items, n, mode).length;
        frames.push(
          snapshot(items, {
            mode,
            pill: `i = ${i} ok`,
            title: `i = ${i}: Subtree Already Valid`,
            caption: `<code>downHeap(${i})</code>: <code>A[${i}] = ${items[i].val}</code> already satisfies ${mode}-heap order — no swap.`,
            state: remainViols ? 'invalid' : 'valid',
            nodeHi: { [i]: 'valid' },
            phase: `buildHeap: i = ${i}`,
            activeRoot: i,
            swapCount: counters.swaps,
            compCount: counters.comps,
          })
        );
      }
    }

    frames.push(
      snapshot(items, {
        mode,
        pill: 'Heap Built!',
        title: `Bottom-Up buildHeap Complete (${counters.swaps} swaps)`,
        caption: `Array <code>[${items.map((x) => x.val).join(', ')}]</code> is now a valid ${mode}-heap in <code>O(n)</code> total work!`,
        state: 'valid',
        phase: 'buildHeap Complete',
        swapCount: counters.swaps,
        compCount: counters.comps,
      })
    );

    return { frames, finalItems: cloneItems(items) };
  }

  function recordHeapSort(startItems, skipBuildIfValid = false) {
    const frames = [];
    const items = cloneItems(startItems);
    const n = items.length;
    const mode = 'max'; // Ascending in-place HeapSort uses a MAX-HEAP!
    const counters = { swaps: 0, comps: 0 };

    if (n <= 1) {
      frames.push(snapshot(items, { mode, heapSize: 0, pill: 'Sorted', title: 'Already Sorted', caption: '0 or 1 element is trivially sorted.', state: 'valid' }));
      return { frames, finalItems: items };
    }

    const needBuild = !skipBuildIfValid || findViolations(items, n, mode).length > 0;
    if (needBuild) {
      const buildRes = recordBuildHeap(items, mode);
      // Copy all buildHeap frames and advance items
      buildRes.frames.forEach((f) => {
        f.data.phase = 'Phase 1: Build Max-Heap';
        frames.push(f);
      });
      const built = buildRes.finalItems;
      for (let k = 0; k < n; k++) items[k] = built[k];
      const lastBuild = frames[frames.length - 1];
      counters.swaps = lastBuild.data.swapCount;
      counters.comps = lastBuild.data.compCount;
    } else {
      frames.push(
        snapshot(items, {
          mode,
          heapSize: n,
          pill: 'Max-Heap Ready',
          title: 'Phase 2: In-Place Ascending HeapSort (Max-Heap Ready)',
          caption: `In-place ascending HeapSort uses a <strong>Max-Heap</strong>: repeatedly swap root <code>A[0]</code> into the end of the unsorted region, shrink the heap boundary, and repair via <code>downHeap(0)</code>.`,
          state: 'valid',
          phase: 'Phase 2: Extract-Max Sort',
        })
      );
    }

    for (let end = n - 1; end >= 1; end--) {
      const maxItem = items[0];
      const leafItem = items[end];

      // Pre-swap highlight
      frames.push(
        snapshot(items, {
          mode,
          heapSize: end + 1,
          pill: `Max → [${end}]`,
          title: `Extract Max ${maxItem.val}: Swap A[0] ↔ A[${end}]`,
          caption: `Maximum remaining element <strong>${maxItem.val}</strong> sits at root <code>[0]</code>. Swap it with last heap leaf <code>A[${end}] = ${leafItem.val}</code> to place <strong>${maxItem.val}</strong> in its final sorted slot!`,
          state: 'transition',
          badgeText: `PHASE 2 — EXTRACT MAX ${maxItem.val} TO [${end}]`,
          nodeHi: { 0: 'amber', [end]: 'active' },
          compareEdge: [0, end],
          phase: `Phase 2: Place slot [${end}]`,
          swapCount: counters.swaps,
          compCount: counters.comps,
        })
      );

      // Perform swap & shrink heap boundary to `end`
      items[0] = leafItem;
      items[end] = maxItem;
      counters.swaps++;

      const viols = findViolations(items, end, mode);
      frames.push(
        snapshot(items, {
          mode,
          heapSize: end,
          pill: `Locked [${end}]`,
          title: viols.length
            ? `Locked ${maxItem.val} at [${end}] — Root ${leafItem.val} Breaks Max-Heap!`
            : `Locked ${maxItem.val} at [${end}] — Remaining Heap Valid`,
          caption: viols.length
            ? `<strong>Invalid remaining heap [0..${end - 1}]:</strong> <strong>${maxItem.val}</strong> is now locked in the sorted suffix <code>[${end}..${
                n - 1
              }]</code>, while <strong>${leafItem.val}</strong> at index <code>0</code> violates max-heap order. Next: <code>downHeap(0)</code> on <code>0..${end - 1}</code>.`
            : `<strong>${maxItem.val}</strong> locked at <code>[${end}]</code>. Remaining heap <code>[0..${end - 1}]</code> is already valid!`,
          state: viols.length ? 'invalid' : 'valid',
          badgeText: viols.length ? `HEAP [0..${end - 1}] VIOLATED — NEEDS downHeap(0)` : `LOCKED [${end}] — HEAP VALID`,
          nodeHi: { 0: viols.length ? 'invalid' : 'valid', [end]: 'valid' },
          swapPair: [0, end],
          phase: `Phase 2: Repair [0..${end - 1}]`,
          swapCount: counters.swaps,
          compCount: counters.comps,
        })
      );

      if (viols.length > 0) {
        runDownHeapFrames(items, 0, end, mode, frames, counters, {
          prefix: `Fix [0..${end - 1}]: `,
          phase: `Phase 2: Repair [0..${end - 1}]`,
          skipPreCheckForRoot: false,
        });
      }
    }

    frames.push(
      snapshot(items, {
        mode,
        heapSize: 0,
        pill: 'Sorted!',
        title: `HeapSort Complete — Ascending Order (${counters.swaps} swaps)`,
        caption: `Final sorted array: <code>[${items.map((x) => x.val + x.tag).join(', ')}]</code>. Total time: <code>O(n log n)</code>, auxiliary space: <code>O(1)</code> in-place (not stable).`,
        state: 'valid',
        badgeText: 'SORTED IN ASCENDING ORDER',
        phase: 'Complete',
        swapCount: counters.swaps,
        compCount: counters.comps,
      })
    );

    return { frames, finalItems: cloneItems(items) };
  }

  // =========================================================================
  // Dual Synchronized Tree + 0-Indexed Array Renderer
  // =========================================================================

  function computeDualLayout(items, heapSize) {
    const n = items.length;
    const levels = n === 0 ? 1 : Math.floor(Math.log2(n)) + 1;
    const maxLeafSlots = Math.pow(2, Math.max(0, levels - 1));
    const treeW = Math.max(660, maxLeafSlots * 64);
    const levelH = 74;
    const topY = 48;

    const treePos = new Map(); // id -> { x, y, idx, inHeap }
    const idxTreePos = [];

    for (let i = 0; i < n; i++) {
      const d = Math.floor(Math.log2(i + 1));
      const posInLevel = i - (Math.pow(2, d) - 1);
      const countInLevel = Math.pow(2, d);
      const x = ((posInLevel + 0.5) / countInLevel) * treeW;
      const y = topY + d * levelH;
      const p = { x, y, idx: i, inHeap: i < heapSize };
      idxTreePos.push(p);
      treePos.set(items[i].id, p);
    }

    const treeBottomY = topY + Math.max(1, levels - 1) * levelH + 46;
    const cellW = Math.min(58, Math.max(40, (treeW - 40) / Math.max(1, n)));
    const cellH = 40;
    const arrTotalW = n * cellW;
    const arrStartX = (treeW - arrTotalW) / 2;
    const arrY = treeBottomY + 46;

    const arrPos = new Map(); // id -> { x, y, idx, inHeap }
    const idxArrPos = [];
    for (let i = 0; i < n; i++) {
      const x = arrStartX + i * cellW + cellW / 2;
      const p = { x, y: arrY, idx: i, inHeap: i < heapSize };
      idxArrPos.push(p);
      arrPos.set(items[i].id, p);
    }

    const bounds = {
      x: Math.min(-36, arrStartX - 36),
      y: 0,
      w: Math.max(treeW + 72, arrTotalW + 72),
      h: arrY + cellH / 2 + 54,
    };

    return { treePos, idxTreePos, arrPos, idxArrPos, cellW, cellH, arrStartX, arrY, treeW, bounds };
  }

  function nodeColors(hl, inHeap, isViolated) {
    if (!inHeap) {
      return { fill: 'var(--green-soft)', stroke: 'var(--green)', text: 'var(--green)', sw: 1.6 };
    }
    if (hl === 'invalid' || isViolated) {
      return { fill: 'var(--red-soft)', stroke: 'var(--red)', text: 'var(--red)', sw: 2.1 };
    }
    if (hl === 'amber') {
      return { fill: 'var(--amber-soft)', stroke: 'var(--amber)', text: 'var(--ink)', sw: 1.9 };
    }
    if (hl === 'valid') {
      return { fill: 'var(--green-soft)', stroke: 'var(--green)', text: 'var(--green)', sw: 1.9 };
    }
    if (hl === 'active') {
      return { fill: 'var(--blue-soft)', stroke: 'var(--blue)', text: 'var(--blue)', sw: 1.9 };
    }
    if (hl === 'muted') {
      return { fill: 'var(--surface)', stroke: 'var(--border-strong)', text: 'var(--ink-secondary)', sw: 1.3 };
    }
    return { fill: 'var(--node-fill)', stroke: 'var(--node-stroke)', text: 'var(--ink)', sw: 1.5 };
  }

  function renderInterpolated(worldG, frameA, frameB, t) {
    Core.clearSvg(worldG);
    const dataA = frameA?.data;
    const dataB = frameB?.data || dataA;
    if (!dataA && !dataB) return { x: 0, y: 0, w: 720, h: 420 };

    const active = t >= 0.5 ? dataB : dataA;
    const layA = computeDualLayout(dataA.items, dataA.heapSize);
    const layB = computeDualLayout(dataB.items, dataB.heapSize);
    const layAct = t >= 0.5 ? layB : layA;
    const itemsAct = active.items;
    const n = itemsAct.length;

    if (n === 0 && !active.extracted) {
      const txt = Core.svgEl('text', { x: 360, y: 180, class: 'svg-meta', 'font-size': 12.5 }, worldG);
      txt.textContent = 'Empty heap';
      return { x: 0, y: 0, w: 720, h: 360 };
    }

    const violEdgeSet = new Set(active.violations.map(([p, c]) => `${p}->${c}`));
    const violNodeSet = new Set();
    active.violations.forEach(([p, c]) => {
      violNodeSet.add(p);
      violNodeSet.add(c);
    });

    if (active.extracted) {
      const et = Core.svgEl(
        'text',
        { x: layAct.treeW - 12, y: 24, class: 'svg-meta', 'text-anchor': 'end', fill: 'var(--green)', 'font-size': 11.5 },
        worldG
      );
      et.textContent = `extracted: ${active.extracted.val}`;
    }

    // 1. Tree edges (trimmed cleanly at node circle radius R so no line enters a circle)
    const R = 20;
    const edgeG = Core.svgEl('g', {}, worldG);
    for (let i = 1; i < n; i++) {
      const p = Math.floor((i - 1) / 2);
      const pPos = layAct.idxTreePos[p];
      const cPos = layAct.idxTreePos[i];
      if (!pPos || !cPos) continue;
      const dx = cPos.x - pPos.x;
      const dy = cPos.y - pPos.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= R * 2 + 1) continue;
      const ux = dx / dist;
      const uy = dy / dist;

      const bothInHeap = i < active.heapSize;
      const isViol = violEdgeSet.has(`${p}->${i}`);
      const isCmp =
        active.compareEdge &&
        ((active.compareEdge[0] === p && active.compareEdge[1] === i) ||
          (active.compareEdge[1] === p && active.compareEdge[0] === i));

      Core.svgEl(
        'line',
        {
          x1: (pPos.x + ux * (R + 0.5)).toFixed(2),
          y1: (pPos.y + uy * (R + 0.5)).toFixed(2),
          x2: (cPos.x - ux * (R + 0.5)).toFixed(2),
          y2: (cPos.y - uy * (R + 0.5)).toFixed(2),
          stroke: !bothInHeap
            ? 'var(--border)'
            : isViol
            ? 'var(--red)'
            : isCmp
            ? 'var(--amber)'
            : 'var(--edge-stroke)',
          'stroke-width': isViol ? 2.2 : isCmp ? 2.0 : 1.35,
          'stroke-dasharray': isViol ? '4 3' : !bothInHeap ? '2 4' : null,
          'stroke-opacity': !bothInHeap ? 0.5 : isViol || isCmp ? 0.95 : 0.85,
        },
        edgeG
      );
    }

    // 2. Clean contiguous 0-indexed array cells
    const arrBgG = Core.svgEl('g', {}, worldG);
    for (let i = 0; i < n; i++) {
      const ap = layAct.idxArrPos[i];
      const inHeap = i < active.heapSize;
      Core.svgEl(
        'rect',
        {
          x: (ap.x - layAct.cellW / 2).toFixed(2),
          y: (ap.y - layAct.cellH / 2).toFixed(2),
          width: layAct.cellW.toFixed(2),
          height: layAct.cellH,
          fill: inHeap ? 'var(--bg)' : 'var(--green-soft)',
          stroke: 'var(--border-strong)',
          'stroke-width': 1,
        },
        arrBgG
      );
      const idxTxt = Core.svgEl(
        'text',
        { x: ap.x.toFixed(2), y: (ap.y + layAct.cellH / 2 + 16).toFixed(2), class: 'svg-meta', 'font-size': 10.5 },
        arrBgG
      );
      idxTxt.textContent = String(i);
    }

    // Heap | Sorted vertical hairline divider during HeapSort
    if (active.heapSize < n && active.heapSize > 0) {
      const divX = layAct.arrStartX + active.heapSize * layAct.cellW;
      Core.svgEl(
        'line',
        {
          x1: divX.toFixed(2),
          y1: (layAct.arrY - layAct.cellH / 2 - 12).toFixed(2),
          x2: divX.toFixed(2),
          y2: (layAct.arrY + layAct.cellH / 2 + 22).toFixed(2),
          stroke: 'var(--green)',
          'stroke-width': 1.8,
        },
        arrBgG
      );
      const hLbl = Core.svgEl(
        'text',
        { x: (divX - 7).toFixed(2), y: (layAct.arrY - layAct.cellH / 2 - 8).toFixed(2), class: 'svg-meta', 'text-anchor': 'end', 'font-size': 10 },
        arrBgG
      );
      hLbl.textContent = 'heap';
      const sLbl = Core.svgEl(
        'text',
        { x: (divX + 7).toFixed(2), y: (layAct.arrY - layAct.cellH / 2 - 8).toFixed(2), class: 'svg-meta', 'text-anchor': 'start', fill: 'var(--green)', 'font-size': 10 },
        arrBgG
      );
      sLbl.textContent = 'sorted';
    }

    // 3. Persistent item interpolation across both Tree & Array
    const mapA = new Map(dataA.items.map((it, idx) => [it.id, { item: it, idx }]));
    const mapB = new Map(dataB.items.map((it, idx) => [it.id, { item: it, idx }]));
    const allIds = new Set([...mapA.keys(), ...mapB.keys()]);

    const treeNodeG = Core.svgEl('g', {}, worldG);
    const arrItemG = Core.svgEl('g', {}, worldG);

    allIds.forEach((id) => {
      const recA = mapA.get(id);
      const recB = mapB.get(id);
      const tA = layA.treePos.get(id);
      const tB = layB.treePos.get(id);
      const aA = layA.arrPos.get(id);
      const aB = layB.arrPos.get(id);
      const rec = t >= 0.5 ? recB || recA : recA || recB;
      const item = rec.item;
      const idx = rec.idx;
      const inHeap = idx < active.heapSize;
      const isViol = violNodeSet.has(idx);
      const hl = active.nodeHi[idx];
      const st = nodeColors(hl, inHeap, isViol);

      let tx, ty, op = 1;
      if (tA && tB) {
        const moved = Math.hypot(tB.x - tA.x, tB.y - tA.y) > 4;
        if (moved && t > 0.005 && t < 0.995) {
          const dir = tA.idx < tB.idx ? 1 : -1;
          const mid = { x: (tA.x + tB.x) / 2 + dir * 22, y: (tA.y + tB.y) / 2 - dir * 8 };
          const p = Core.quadBezier(tA, mid, tB, t);
          tx = p.x; ty = p.y;
        } else {
          tx = Core.lerp(tA.x, tB.x, t);
          ty = Core.lerp(tA.y, tB.y, t);
        }
      } else if (tB) {
        tx = tB.x; ty = Core.lerp(tB.y - 20, tB.y, t); op = t;
      } else {
        tx = tA.x; ty = Core.lerp(tA.y, tA.y - 20, t); op = 1 - t;
      }

      if (op > 0.02) {
        const g = Core.svgEl('g', { transform: `translate(${tx.toFixed(2)}, ${ty.toFixed(2)})`, opacity: (op * (inHeap ? 1 : 0.42)).toFixed(3) }, treeNodeG);
        Core.svgEl('circle', { r: R, fill: st.fill, stroke: st.stroke, 'stroke-width': st.sw }, g);
        const kt = Core.svgEl('text', { y: 0.5, class: 'svg-key', fill: st.text }, g);
        kt.textContent = item.tag ? `${item.val}${item.tag}` : String(item.val);

        // Quiet index superscript on the open side away from incoming parent edge
        const isLeftChild = idx > 0 && idx % 2 === 1;
        const itxt = Core.svgEl(
          'text',
          {
            x: isLeftChild ? -R - 5 : R + 5,
            y: -R + 5,
            class: 'svg-meta',
            'text-anchor': isLeftChild ? 'end' : 'start',
            'font-size': 9.5,
          },
          g
        );
        itxt.textContent = String(idx);
      }

      let ax, ay, aOp = 1;
      if (aA && aB) {
        const moved = Math.abs(aB.x - aA.x) > 3;
        if (moved && t > 0.005 && t < 0.995) {
          const lift = aA.idx < aB.idx ? -30 : 18;
          const mid = { x: (aA.x + aB.x) / 2, y: (aA.y + aB.y) / 2 + lift };
          const p = Core.quadBezier(aA, mid, aB, t);
          ax = p.x; ay = p.y;
          if (aA.idx < aB.idx) {
            Core.svgEl(
              'path',
              {
                d: `M ${aA.x.toFixed(1)} ${(aA.y - 20).toFixed(1)} Q ${mid.x.toFixed(1)} ${(aA.y - 44).toFixed(1)} ${aB.x.toFixed(1)} ${(aB.y - 20).toFixed(1)}`,
                fill: 'none',
                stroke: 'var(--amber)',
                'stroke-width': 1.3,
                'stroke-dasharray': '3 3',
                opacity: (Math.sin(t * Math.PI) * 0.75).toFixed(3),
              },
              arrBgG
            );
          }
        } else {
          ax = Core.lerp(aA.x, aB.x, t);
          ay = Core.lerp(aA.y, aB.y, t);
        }
      } else if (aB) {
        ax = aB.x; ay = Core.lerp(aB.y - 20, aB.y, t); aOp = t;
      } else {
        ax = aA.x; ay = Core.lerp(aA.y, aA.y - 20, t); aOp = 1 - t;
      }

      if (aOp > 0.02) {
        const ag = Core.svgEl('g', { transform: `translate(${ax.toFixed(2)}, ${ay.toFixed(2)})`, opacity: aOp.toFixed(3) }, arrItemG);
        if (hl || isViol) {
          Core.svgEl(
            'rect',
            {
              x: (-layAct.cellW / 2 + 2).toFixed(2),
              y: (-layAct.cellH / 2 + 2).toFixed(2),
              width: (layAct.cellW - 4).toFixed(2),
              height: (layAct.cellH - 4).toFixed(2),
              rx: 3,
              fill: st.fill,
              stroke: st.stroke,
              'stroke-width': 1.5,
            },
            ag
          );
        }
        const at = Core.svgEl('text', { y: 0.5, class: 'svg-key', 'font-size': 13, fill: st.text }, ag);
        at.textContent = item.tag ? `${item.val}${item.tag}` : String(item.val);
      }
    });

    return {
      x: Core.lerp(layA.bounds.x, layB.bounds.x, t),
      y: Core.lerp(layA.bounds.y, layB.bounds.y, t),
      w: Core.lerp(layA.bounds.w, layB.bounds.w, t),
      h: Core.lerp(layA.bounds.h, layB.bounds.h, t),
    };
  }

  function computeUnifiedBounds(frames) {
    if (!frames || !frames.length) return { x: -36, y: 0, w: 720, h: 380 };
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    let found = false;
    frames.forEach((f) => {
      if (!f?.data?.items?.length) return;
      const b = computeDualLayout(f.data.items, f.data.heapSize).bounds;
      minX = Math.min(minX, b.x);
      maxX = Math.max(maxX, b.x + b.w);
      minY = Math.min(minY, b.y);
      maxY = Math.max(maxY, b.y + b.h);
      found = true;
    });
    if (!found) return { x: -36, y: 0, w: 720, h: 380 };
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
  }

  NS.Heap = {
    PRESETS,
    wrapValues,
    cloneItems,
    findViolations,
    snapshot,
    recordUpHeapInsert,
    recordRemoveRoot,
    recordBuildHeap,
    recordHeapSort,
    computeUnifiedBounds,
    renderInterpolated,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = NS.Heap;
  }
})(typeof window !== 'undefined' ? window : globalThis);
