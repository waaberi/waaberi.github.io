(function (root) {
  'use strict';

  const NS = (root.AlgoStudio = root.AlgoStudio || {});
  const Core = NS.Core || (typeof require !== 'undefined' ? require('./core.js') : null);

  let _uid = 1;
  function nextNodeId() {
    return 't24_' + _uid++;
  }

  function mk(keys, children = null, id = null) {
    return {
      id: id || nextNodeId(),
      keys: [...keys],
      children: children ? children : Array(keys.length + 1).fill(null),
    };
  }

  function cloneTree(nd) {
    if (!nd) return null;
    return {
      id: nd.id,
      keys: [...nd.keys],
      children: nd.children.map(cloneTree),
    };
  }

  function isLeafInternal(nd) {
    return nd.children.every((c) => c === null);
  }

  function countKeysAndDepth(nd) {
    if (!nd) return { keys: 0, nodes: 0, height: 0, valid: true };
    let keys = nd.keys.length;
    let nodes = 1;
    let valid = nd.keys.length >= 1 && nd.keys.length <= 3 && nd.children.length === nd.keys.length + 1;
    let childHeights = new Set();
    if (isLeafInternal(nd)) {
      return { keys, nodes, height: 1, valid };
    }
    for (const c of nd.children) {
      if (!c) {
        valid = false;
      } else {
        const sub = countKeysAndDepth(c);
        keys += sub.keys;
        nodes += sub.nodes;
        if (!sub.valid) valid = false;
        childHeights.add(sub.height);
      }
    }
    if (childHeights.size !== 1) valid = false;
    const h = childHeights.size ? [...childHeights][0] + 1 : 1;
    return { keys, nodes, height: h, valid };
  }

  function toInorderKeys(nd, out = []) {
    if (!nd) return out;
    for (let i = 0; i < nd.keys.length; i++) {
      if (nd.children[i]) toInorderKeys(nd.children[i], out);
      out.push(nd.keys[i]);
    }
    if (nd.children[nd.keys.length]) toInorderKeys(nd.children[nd.keys.length], out);
    return out;
  }

  const PRESETS = {
    problem61T1: {
      name: 'Problem 6.1 — Tree T₁',
      description: 'Problem 6.1: Insert 99 (cascading split) · Problem 6.2: Delete 10 (transfer).',
      suggestedInsert: 99,
      suggestedDelete: 10,
      build: () =>
        mk([20, 45, 70], [mk([10]), mk([28, 36]), mk([55]), mk([78, 84, 92])]),
    },
    problem61T2: {
      name: 'Problem 6.1 — Tree T₂',
      description: 'Problem 6.1: Delete 25 (successor 35 + cascading double fusion + root collapse).',
      suggestedInsert: 40,
      suggestedDelete: 25,
      build: () =>
        mk([50], [
          mk([25], [mk([15]), mk([35])]),
          mk([75], [mk([65]), mk([85, 95])]),
        ]),
    },
    empty: {
      name: 'Empty Tree',
      description: 'Insert keys to build a (2,4) tree from scratch.',
      suggestedInsert: 10,
      suggestedDelete: 10,
      build: () => null,
    },
  };

  function snapshot(rootNode, opts) {
    const copy = cloneTree(rootNode);
    const stats = countKeysAndDepth(copy);
    const defaultState = stats.valid ? 'valid' : 'invalid';
    return {
      pill: opts.pill || 'Step',
      title: opts.title || '',
      caption: opts.caption || '',
      state: opts.state || defaultState,
      badgeText: opts.badgeText || (stats.valid ? 'VALID (2,4) TREE' : 'INVARIANT VIOLATED'),
      data: {
        tree: copy,
        nodeHi: opts.nodeHi || {}, // { [nodeId]: 'active' | 'invalid' | 'amber' | 'valid' }
        nodeLabel: opts.nodeLabel || {}, // { [nodeId]: string }
        keyHi: opts.keyHi || {}, // { [`${nodeId}:${keyIdx}`]: 'active' | 'invalid' | 'amber' | 'valid' }
        edgeHi: opts.edgeHi || {}, // { [`${parentId}->${childId}`]: 'active' | 'invalid' | 'amber' }
        stats,
      },
    };
  }

  function recordInsert(startRoot, k, promoteMode = 'k3') {
    const frames = [];
    let rootNode = cloneTree(startRoot);
    const promoIdx = promoteMode === 'k2' ? 1 : 2; // k3 = index 2 (CSI 2110 default), k2 = index 1
    const promoLabel = promoteMode === 'k2' ? '2nd key (k₂)' : '3rd key (k₃)';

    if (!rootNode) {
      frames.push(
        snapshot(null, {
          pill: 'Start',
          title: `Insert ${k} into empty (2,4) tree`,
          caption: `Tree is empty. Inserting <strong>${k}</strong> creates a new 2-node root with two external leaves.`,
          state: 'transition',
          badgeText: 'EMPTY TREE',
        })
      );
      rootNode = mk([k], [null, null]);
      frames.push(
        snapshot(rootNode, {
          pill: `Insert ${k}`,
          title: `Inserted ${k} as root`,
          caption: `<strong>${k}</strong> is now a valid 2-node root with external leaves at depth 1.`,
          state: 'valid',
          nodeHi: { [rootNode.id]: 'valid' },
          keyHi: { [`${rootNode.id}:0`]: 'valid' },
          nodeLabel: { [rootNode.id]: 'new root' },
        })
      );
      return { frames, finalTree: cloneTree(rootNode) };
    }

    frames.push(
      snapshot(rootNode, {
        pill: 'Start',
        title: `Start — Insert ${k} (promote ${promoLabel})`,
        caption: `Search down to the lowest internal node so all external leaves remain at uniform depth. Convention: split promotes <strong>${promoLabel}</strong>.`,
        state: 'valid',
      })
    );

    const path = [];
    const nodeHi = {};
    const edgeHi = {};
    let curr = rootNode;

    while (!isLeafInternal(curr)) {
      nodeHi[curr.id] = 'active';
      let i = 0;
      while (i < curr.keys.length && k > curr.keys[i]) i++;
      if (i < curr.keys.length && curr.keys[i] === k) {
        frames.push(
          snapshot(rootNode, {
            pill: 'Duplicate',
            title: `${k} already exists`,
            caption: `Key <strong>${k}</strong> is already present in <code>[${curr.keys.join(' | ')}]</code>.`,
            state: 'valid',
            nodeHi: { ...nodeHi, [curr.id]: 'amber' },
            keyHi: { [`${curr.id}:${i}`]: 'amber' },
            edgeHi: { ...edgeHi },
          })
        );
        return { frames, finalTree: cloneTree(rootNode) };
      }
      path.push({ node: curr, idx: i });
      const next = curr.children[i];
      edgeHi[`${curr.id}->${next.id}`] = 'active';
      curr = next;
    }

    const dupIdx = curr.keys.indexOf(k);
    if (dupIdx !== -1) {
      frames.push(
        snapshot(rootNode, {
          pill: 'Duplicate',
          title: `${k} already exists`,
          caption: `Key <strong>${k}</strong> is already present in <code>[${curr.keys.join(' | ')}]</code>.`,
          state: 'valid',
          nodeHi: { ...nodeHi, [curr.id]: 'amber' },
          keyHi: { [`${curr.id}:${dupIdx}`]: 'amber' },
          edgeHi: { ...edgeHi },
        })
      );
      return { frames, finalTree: cloneTree(rootNode) };
    }

    nodeHi[curr.id] = 'active';
    frames.push(
      snapshot(rootNode, {
        pill: 'Search',
        title: `Search reaches bottom node [${curr.keys.join(' | ')}]`,
        caption: `Comparisons guide <strong>${k}</strong> down to bottom internal node <code>[${curr.keys.join(' | ')}]</code>. Inserting here preserves uniform leaf depth.`,
        state: 'transition',
        badgeText: 'TARGET LEAF LEVEL FOUND',
        nodeHi: { ...nodeHi },
        edgeHi: { ...edgeHi },
        nodeLabel: { [curr.id]: `insert ${k} here` },
      })
    );

    // Raw insert into curr
    let pos = 0;
    while (pos < curr.keys.length && k > curr.keys[pos]) pos++;
    curr.keys.splice(pos, 0, k);
    curr.children.splice(pos, 0, null);

    if (curr.keys.length < 4) {
      frames.push(
        snapshot(rootNode, {
          pill: 'Done',
          title: `Inserted ${k} — No Overflow!`,
          caption: `Node <code>[${curr.keys.join(' | ')}]</code> now has ${curr.keys.length} key(s) (≤ 3), so all (2,4) invariants hold immediately.`,
          state: 'valid',
          nodeHi: { [curr.id]: 'valid' },
          keyHi: { [`${curr.id}:${pos}`]: 'valid' },
          nodeLabel: { [curr.id]: `${curr.keys.length + 1}-node (ok)` },
        })
      );
      return { frames, finalTree: cloneTree(rootNode) };
    }

    // Overflow cascade loop!
    let splitNum = 0;
    while (curr.keys.length === 4) {
      splitNum++;
      const promoted = curr.keys[promoIdx];
      const leftKeys = curr.keys.slice(0, promoIdx);
      const rightKeys = curr.keys.slice(promoIdx + 1);

      const kh = {};
      kh[`${curr.id}:${promoIdx}`] = 'active';
      const insPos = curr.keys.indexOf(k);
      if (insPos !== -1 && insPos !== promoIdx) kh[`${curr.id}:${insPos}`] = 'invalid';

      frames.push(
        snapshot(rootNode, {
          pill: `OVERFLOW #${splitNum}`,
          title: `Overflow (5-node)! [${curr.keys.join(' | ')}] has 4 keys`,
          caption: `<strong>Invalid 5-node!</strong> Max allowed is 3 keys (4 children). Split into <code>[${leftKeys.join(' | ')}]</code> and <code>[${rightKeys.join(' | ')}]</code>, promoting <strong>${promoLabel} = ${promoted}</strong> upward.`,
          state: 'invalid',
          badgeText: `OVERFLOW — 4 KEYS IN NODE (PROMOTE ${promoted})`,
          nodeHi: { [curr.id]: 'invalid' },
          keyHi: kh,
          nodeLabel: { [curr.id]: `OVERFLOW! promote ${promoted}` },
        })
      );

      const leftNode = mk(leftKeys, curr.children.slice(0, promoIdx + 1), curr.id); // preserve left id for smooth slide
      const rightNode = mk(rightKeys, curr.children.slice(promoIdx + 1));

      if (path.length === 0) {
        const newRoot = mk([promoted], [leftNode, rightNode]);
        rootNode = newRoot;
        frames.push(
          snapshot(rootNode, {
            pill: 'Root Split',
            title: `Root Split — ${promoted} Becomes New Root (Height +1)`,
            caption: `No parent above the overflowing root, so <strong>${promoted}</strong> forms a new 2-node root with children <code>[${leftKeys.join(' | ')}]</code> and <code>[${rightKeys.join(' | ')}]</code>. Tree height grew by 1 uniformly!`,
            state: 'valid',
            badgeText: 'VALID (2,4) TREE — HEIGHT +1',
            nodeHi: { [newRoot.id]: 'valid', [leftNode.id]: 'active', [rightNode.id]: 'active' },
            keyHi: { [`${newRoot.id}:0`]: 'valid' },
            nodeLabel: { [newRoot.id]: 'new root (+1 height)', [leftNode.id]: 'left', [rightNode.id]: 'right' },
          })
        );
        break;
      } else {
        const parentStep = path.pop();
        const p = parentStep.node;
        const idx = parentStep.idx;
        p.keys.splice(idx, 0, promoted);
        p.children.splice(idx, 1, leftNode, rightNode);

        if (p.keys.length < 4) {
          frames.push(
            snapshot(rootNode, {
              pill: `Split #${splitNum} Done`,
              title: `Split Complete — ${promoted} Promoted into Parent`,
              caption: `<strong>${promoted}</strong> rose into <code>[${p.keys.join(' | ')}]</code>, which now has ${p.keys.length} key(s) (≤ 3). Cascade stops!`,
              state: 'valid',
              nodeHi: { [p.id]: 'valid', [leftNode.id]: 'active', [rightNode.id]: 'active' },
              keyHi: { [`${p.id}:${idx}`]: 'valid' },
              nodeLabel: { [p.id]: `received ${promoted}` },
            })
          );
          break;
        }
        // Parent ALSO overflowed — loop will immediately record the next INVALID overflow frame!
        curr = p;
      }
    }

    return { frames, finalTree: cloneTree(rootNode) };
  }

  function recordDelete(startRoot, k) {
    const frames = [];
    let rootNode = cloneTree(startRoot);

    if (!rootNode) {
      frames.push(snapshot(null, { pill: 'Empty', title: 'Tree is empty', caption: 'Nothing to delete.', state: 'valid' }));
      return { frames, finalTree: null };
    }

    frames.push(
      snapshot(rootNode, {
        pill: 'Start',
        title: `Start — Delete ${k}`,
        caption: `Search for <strong>${k}</strong>. If found above the bottom level, swap with its <strong>inorder successor</strong>, then delete from the bottom node and fix any underflow (<code>∅</code>).`,
        state: 'valid',
      })
    );

    const path = [];
    const nodeHi = {};
    const edgeHi = {};
    let curr = rootNode;
    let foundIdx = -1;

    while (curr) {
      nodeHi[curr.id] = 'active';
      let i = 0;
      while (i < curr.keys.length && k > curr.keys[i]) i++;
      if (i < curr.keys.length && curr.keys[i] === k) {
        foundIdx = i;
        break;
      }
      if (isLeafInternal(curr)) break;
      path.push({ node: curr, idx: i });
      const next = curr.children[i];
      edgeHi[`${curr.id}->${next.id}`] = 'active';
      curr = next;
    }

    if (foundIdx === -1) {
      frames.push(
        snapshot(rootNode, {
          pill: 'Not Found',
          title: `Key ${k} not found`,
          caption: `Key <strong>${k}</strong> is not in the tree.`,
          state: 'valid',
          nodeHi,
          edgeHi,
        })
      );
      return { frames, finalTree: cloneTree(rootNode) };
    }

    // If not at bottom internal level, swap with inorder successor!
    if (!isLeafInternal(curr)) {
      const target = curr;
      const targetPos = foundIdx;

      path.push({ node: curr, idx: foundIdx + 1 });
      curr = curr.children[foundIdx + 1];
      while (!isLeafInternal(curr)) {
        path.push({ node: curr, idx: 0 });
        curr = curr.children[0];
      }
      const succ = curr.keys[0];

      frames.push(
        snapshot(rootNode, {
          pill: 'Find Successor',
          title: `Upper-Node Delete: Inorder Successor of ${k} is ${succ}`,
          caption: `<strong>${k}</strong> is in an upper internal node. Step into child <code>${targetPos + 1}</code> and walk leftmost to the bottom level to find inorder successor <strong>${succ}</strong>.`,
          state: 'transition',
          badgeText: `SUCCESSOR SWAP: ${k} ← ${succ}`,
          nodeHi: { [target.id]: 'invalid', [curr.id]: 'active' },
          keyHi: { [`${target.id}:${targetPos}`]: 'invalid', [`${curr.id}:0`]: 'active' },
          nodeLabel: { [target.id]: `delete ${k}`, [curr.id]: `successor: ${succ}` },
        })
      );

      // INTERMEDIARY DUPLICATE STATE: copy successor up before deleting bottom copy
      target.keys[targetPos] = succ;
      frames.push(
        snapshot(rootNode, {
          pill: 'Swap Up (Dup!)',
          title: `Replaced ${k} with ${succ} — Duplicate ${succ} at Bottom`,
          caption: `<strong>Intermediary state:</strong> <strong>${succ}</strong> replaced <strong>${k}</strong> upstairs, leaving a duplicate <strong>${succ}</strong> in the bottom node to be removed next.`,
          state: 'invalid',
          badgeText: `INTERMEDIATE — DUPLICATE KEY ${succ}`,
          nodeHi: { [target.id]: 'amber', [curr.id]: 'invalid' },
          keyHi: { [`${target.id}:${targetPos}`]: 'amber', [`${curr.id}:0`]: 'invalid' },
          nodeLabel: { [target.id]: `replaced with ${succ}`, [curr.id]: `remove ${succ}` },
        })
      );

      foundIdx = 0;
    }

    const removedKey = curr.keys[foundIdx];
    curr.keys.splice(foundIdx, 1);
    curr.children.splice(foundIdx, 1);

    // Deleted directly from root
    if (path.length === 0) {
      if (curr.keys.length === 0) {
        frames.push(
          snapshot(null, {
            pill: 'Empty',
            title: `Deleted ${k} — Tree is Now Empty`,
            caption: `Removed the final key in the tree.`,
            state: 'valid',
          })
        );
        return { frames, finalTree: null };
      }
      frames.push(
        snapshot(rootNode, {
          pill: 'Done',
          title: `Deleted ${k} from Root — No Underflow`,
          caption: `Root still holds ${curr.keys.length} key(s). Tree stays valid!`,
          state: 'valid',
          nodeHi: { [curr.id]: 'valid' },
        })
      );
      return { frames, finalTree: cloneTree(rootNode) };
    }

    // No underflow at bottom node
    if (curr.keys.length > 0) {
      frames.push(
        snapshot(rootNode, {
          pill: 'Done',
          title: `Removed ${removedKey} — No Underflow!`,
          caption: `Node <code>[${curr.keys.join(' | ')}]</code> still has ${curr.keys.length} key(s) (≥ 1), so no transfer or fusion is needed.`,
          state: 'valid',
          nodeHi: { [curr.id]: 'valid' },
          nodeLabel: { [curr.id]: 'no underflow' },
        })
      );
      return { frames, finalTree: cloneTree(rootNode) };
    }

    // UNDERFLOW CASCADE LOOP!
    let stepNum = 0;
    while (curr.keys.length === 0 && path.length > 0) {
      stepNum++;
      const parentStep = path.pop();
      const p = parentStep.node;
      const idx = parentStep.idx;
      const leftSib = idx > 0 ? p.children[idx - 1] : null;
      const rightSib = idx < p.children.length - 1 ? p.children[idx + 1] : null;

      // Check adjacent siblings for Transfer (≥ 2 keys)
      if (leftSib && leftSib.keys.length >= 2) {
        const sep = p.keys[idx - 1];
        const lend = leftSib.keys[leftSib.keys.length - 1];
        frames.push(
          snapshot(rootNode, {
            pill: `UNDERFLOW #${stepNum}`,
            title: `Underflow (∅)! Left Sibling [${leftSib.keys.join(' | ')}] Can Transfer`,
            caption: `<strong>Invalid 1-node (∅)!</strong> Adjacent left sibling has ${leftSib.keys.length} keys (≥ 2). Next: <strong>Transfer</strong> — parent separator <strong>${sep}</strong> drops down into ∅ while sibling's <strong>${lend}</strong> rises into the parent.`,
            state: 'invalid',
            badgeText: `UNDERFLOW (∅) — TRANSFER FROM LEFT SIBLING`,
            nodeHi: { [curr.id]: 'invalid', [leftSib.id]: 'active', [p.id]: 'amber' },
            keyHi: { [`${p.id}:${idx - 1}`]: 'amber', [`${leftSib.id}:${leftSib.keys.length - 1}`]: 'active' },
            nodeLabel: { [curr.id]: 'UNDERFLOW (∅)', [leftSib.id]: 'can lend ' + lend },
          })
        );

        const pulled = p.keys[idx - 1];
        const pushed = leftSib.keys.pop();
        p.keys[idx - 1] = pushed;
        curr.keys.unshift(pulled);
        curr.children.unshift(leftSib.children.pop());

        frames.push(
          snapshot(rootNode, {
            pill: 'Transfer Done',
            title: `Transfer Complete — Stops in O(1)!`,
            caption: `<strong>${pulled}</strong> dropped from parent, <strong>${pushed}</strong> rose from the left sibling, and the rightmost child shifted across. Parent kept the same key count — underflow cannot cascade!`,
            state: 'valid',
            nodeHi: { [p.id]: 'active', [curr.id]: 'valid', [leftSib.id]: 'active' },
            keyHi: { [`${p.id}:${idx - 1}`]: 'active', [`${curr.id}:0`]: 'amber' },
            nodeLabel: { [p.id]: `got ${pushed}`, [curr.id]: `got ${pulled}` },
          })
        );
        break;
      } else if (rightSib && rightSib.keys.length >= 2) {
        const sep = p.keys[idx];
        const lend = rightSib.keys[0];
        frames.push(
          snapshot(rootNode, {
            pill: `UNDERFLOW #${stepNum}`,
            title: `Underflow (∅)! Right Sibling [${rightSib.keys.join(' | ')}] Can Transfer`,
            caption: `<strong>Invalid 1-node (∅)!</strong> Adjacent right sibling has ${rightSib.keys.length} keys (≥ 2). Next: <strong>Transfer</strong> — parent separator <strong>${sep}</strong> drops down into ∅ while sibling's <strong>${lend}</strong> rises into the parent.`,
            state: 'invalid',
            badgeText: `UNDERFLOW (∅) — TRANSFER FROM RIGHT SIBLING`,
            nodeHi: { [curr.id]: 'invalid', [rightSib.id]: 'active', [p.id]: 'amber' },
            keyHi: { [`${p.id}:${idx}`]: 'amber', [`${rightSib.id}:0`]: 'active' },
            nodeLabel: { [curr.id]: 'UNDERFLOW (∅)', [rightSib.id]: 'can lend ' + lend },
          })
        );

        const pulled = p.keys[idx];
        const pushed = rightSib.keys.shift();
        p.keys[idx] = pushed;
        curr.keys.push(pulled);
        curr.children.push(rightSib.children.shift());

        frames.push(
          snapshot(rootNode, {
            pill: 'Transfer Done',
            title: `Transfer Complete — Stops in O(1)!`,
            caption: `<strong>${pulled}</strong> dropped from parent, <strong>${pushed}</strong> rose from the right sibling, and the leftmost child shifted across. Parent key count is unchanged — done!`,
            state: 'valid',
            nodeHi: { [p.id]: 'active', [curr.id]: 'valid', [rightSib.id]: 'active' },
            keyHi: { [`${p.id}:${idx}`]: 'active', [`${curr.id}:0`]: 'amber' },
            nodeLabel: { [p.id]: `got ${pushed}`, [curr.id]: `got ${pulled}` },
          })
        );
        break;
      } else {
        // FUSION (neither adjacent sibling has ≥ 2 keys)
        const fuseLeft = !!leftSib;
        const sib = fuseLeft ? leftSib : rightSib;
        const sepIdx = fuseLeft ? idx - 1 : idx;
        const sep = p.keys[sepIdx];

        frames.push(
          snapshot(rootNode, {
            pill: `UNDERFLOW #${stepNum}`,
            title: `Underflow (∅)! Adjacent Sibling [${sib.keys.join(' | ')}] is a 2-Node → Fusion`,
            caption: `<strong>Invalid 1-node (∅)!</strong> No adjacent sibling has a spare key (cousins cannot lend!). Next: <strong>Fusion</strong> — pull parent separator <strong>${sep}</strong> down to merge <code>[${sib.keys.join(' | ')}]</code> + <strong>${sep}</strong> + <code>∅</code>.`,
            state: 'invalid',
            badgeText: `UNDERFLOW (∅) — FUSION WITH [${sib.keys.join(' | ')}]`,
            nodeHi: { [curr.id]: 'invalid', [sib.id]: 'amber', [p.id]: 'amber' },
            keyHi: { [`${p.id}:${sepIdx}`]: 'amber' },
            nodeLabel: { [curr.id]: 'UNDERFLOW (∅)', [sib.id]: "2-node (can't lend)" },
          })
        );

        p.keys.splice(sepIdx, 1);
        if (fuseLeft) {
          sib.keys.push(sep);
          sib.children.push(curr.children[0]);
        } else {
          sib.keys.unshift(sep);
          sib.children.unshift(curr.children[0]);
        }
        p.children.splice(idx, 1);

        if (path.length === 0 && p.keys.length === 0) {
          // EXPLICIT INTERMEDIARY INVALID EMPTY ROOT FRAME!
          frames.push(
            snapshot(rootNode, {
              pill: `Fusion #${stepNum} (Empty Root!)`,
              title: `Fusion Formed [${sib.keys.join(' | ')}] — Root is Now Empty (∅)!`,
              caption: `<strong>Intermediary invalid empty root!</strong> Pulling <strong>${sep}</strong> down left the root with 0 keys and 1 child. Next: discard the empty root so <code>[${sib.keys.join(' | ')}]</code> becomes the new root (height −1).`,
              state: 'invalid',
              badgeText: 'INVALID — EMPTY ROOT (∅) BEFORE COLLAPSE',
              nodeHi: { [p.id]: 'invalid', [sib.id]: 'amber' },
              keyHi: { [`${sib.id}:${fuseLeft ? sib.keys.length - 1 : 0}`]: 'amber' },
              nodeLabel: { [p.id]: 'EMPTY ROOT (∅)', [sib.id]: `fused with ${sep}` },
            })
          );

          rootNode = sib;
          frames.push(
            snapshot(rootNode, {
              pill: 'Root Collapse',
              title: `Empty Root Collapsed — Height Decreased by 1`,
              caption: `Discarded the empty root! <code>[${rootNode.keys.join(' | ')}]</code> is now the new root and all external leaves moved up by 1 level together.`,
              state: 'valid',
              badgeText: 'VALID (2,4) TREE — HEIGHT −1',
              nodeHi: { [rootNode.id]: 'valid' },
              nodeLabel: { [rootNode.id]: 'new root (−1 height)' },
            })
          );
          break;
        } else if (p.keys.length > 0) {
          frames.push(
            snapshot(rootNode, {
              pill: `Fusion #${stepNum} Done`,
              title: `Fusion Complete — Parent Still Has ${p.keys.length} Key(s)`,
              caption: `Pulled <strong>${sep}</strong> down into <code>[${sib.keys.join(' | ')}]</code>. Parent <code>[${p.keys.join(' | ')}]</code> did not underflow, so cascade stops!`,
              state: 'valid',
              nodeHi: { [sib.id]: 'valid', [p.id]: 'active' },
              keyHi: { [`${sib.id}:${fuseLeft ? sib.keys.length - 1 : 0}`]: 'amber' },
              nodeLabel: { [sib.id]: `fused with ${sep}` },
            })
          );
          break;
        } else {
          // Parent itself became ∅ and is NOT root — cascade up to parent!
          frames.push(
            snapshot(rootNode, {
              pill: `Fusion #${stepNum} → Cascade`,
              title: `Fusion Emptied Parent — Underflow Cascades Upward!`,
              caption: `<strong>Cascading underflow!</strong> Pulling <strong>${sep}</strong> down formed <code>[${sib.keys.join(' | ')}]</code>, but left its parent empty (<code>∅</code>). Continue resolving at the parent level!`,
              state: 'invalid',
              badgeText: `CASCADE — PARENT UNDERFLOWED (∅)`,
              nodeHi: { [p.id]: 'invalid', [sib.id]: 'amber' },
              keyHi: { [`${sib.id}:${fuseLeft ? sib.keys.length - 1 : 0}`]: 'amber' },
              nodeLabel: { [p.id]: 'UNDERFLOW (∅)', [sib.id]: `fused with ${sep}` },
            })
          );
          curr = p;
        }
      }
    }

    return { frames, finalTree: cloneTree(rootNode) };
  }

  function recordSearch(startRoot, k) {
    const frames = [];
    const rootCopy = cloneTree(startRoot);
    if (!rootCopy) {
      frames.push(snapshot(null, { pill: 'Empty', title: 'Tree is empty', caption: `${k} not found.`, state: 'valid' }));
      return { frames, finalTree: null };
    }
    const nodeHi = {};
    const edgeHi = {};
    let curr = rootCopy;
    while (curr) {
      nodeHi[curr.id] = 'active';
      let i = 0;
      while (i < curr.keys.length && k > curr.keys[i]) i++;
      if (i < curr.keys.length && curr.keys[i] === k) {
        frames.push(
          snapshot(rootCopy, {
            pill: `Found ${k}`,
            title: `Found ${k} in [${curr.keys.join(' | ')}]`,
            caption: `Key <strong>${k}</strong> matched at index ${i} of node <code>[${curr.keys.join(' | ')}]</code>.`,
            state: 'valid',
            nodeHi: { ...nodeHi, [curr.id]: 'valid' },
            keyHi: { [`${curr.id}:${i}`]: 'valid' },
            edgeHi: { ...edgeHi },
          })
        );
        return { frames, finalTree: cloneTree(rootCopy) };
      }
      const next = curr.children[i];
      frames.push(
        snapshot(rootCopy, {
          pill: `Visit [${curr.keys.join('|')}]`,
          title: `Inspect [${curr.keys.join(' | ')}]`,
          caption: next
            ? `Compare <strong>${k}</strong> against <code>[${curr.keys.join(' | ')}]</code> → descend into child branch <strong>#${i}</strong>.`
            : `Reached bottom internal node <code>[${curr.keys.join(' | ')}]</code>; <strong>${k}</strong> falls into an external leaf (not found).`,
          state: 'transition',
          badgeText: `SEARCHING FOR ${k}`,
          nodeHi: { ...nodeHi },
          edgeHi: { ...edgeHi },
        })
      );
      if (!next) break;
      edgeHi[`${curr.id}->${next.id}`] = 'active';
      curr = next;
    }
    frames.push(
      snapshot(rootCopy, {
        pill: 'Not Found',
        title: `${k} Not Found`,
        caption: `Search ended at an external leaf — key <strong>${k}</strong> is not in the tree.`,
        state: 'valid',
        nodeHi,
        edgeHi,
      })
    );
    return { frames, finalTree: cloneTree(rootCopy) };
  }

  // =========================================================================
  // Layout & Smooth Continuous Animator
  // =========================================================================

  function computeLayout(tree, showLeaves = true) {
    if (!tree) {
      return {
        nodes: new Map(),
        edges: [],
        leaves: [],
        keyPos: new Map(),
        bounds: { x: 0, y: 0, w: 720, h: 320 },
      };
    }

    const NODE_H = 34;
    const LEVEL_H = 82;
    const SIB_GAP = 22;
    const LEAF_SIZE = 9;
    const LEAF_OFFSET = 48;

    function nodeW(nd) {
      return Math.max(52, nd.keys.length * 36 + 18);
    }

    function measure(nd) {
      const w = nodeW(nd);
      const hasInt = !isLeafInternal(nd);
      if (!hasInt) {
        nd._w = w;
        nd._subW = Math.max(w + 14, showLeaves ? nd.children.length * 22 : w);
        nd._depth = 1;
        return;
      }
      let sum = 0;
      let maxD = 0;
      nd.children.forEach((c, idx) => {
        if (c) {
          measure(c);
          sum += c._subW;
          if (c._depth > maxD) maxD = c._depth;
        } else {
          sum += 20;
        }
        if (idx > 0) sum += SIB_GAP;
      });
      nd._w = w;
      nd._subW = Math.max(w, sum);
      nd._depth = maxD + 1;
    }

    function assign(nd, cx, y) {
      nd._x = cx;
      nd._y = y;
      if (isLeafInternal(nd)) return;
      let total = 0;
      nd.children.forEach((c, idx) => {
        total += c ? c._subW : 20;
        if (idx > 0) total += SIB_GAP;
      });
      let curX = cx - total / 2;
      nd.children.forEach((c) => {
        const cw = c ? c._subW : 20;
        if (c) assign(c, curX + cw / 2, y + LEVEL_H);
        curX += cw + SIB_GAP;
      });
    }

    measure(tree);
    assign(tree, 0, 0);

    const nodes = new Map();
    const edges = [];
    const leaves = [];
    const keyPos = new Map();

    function collect(nd) {
      const numC = nd.children.length;
      const hasInt = !isLeafInternal(nd);

      function anchorX(i) {
        if (numC === 1) return nd._x;
        const pad = 11;
        const span = nd._w - pad * 2;
        return nd._x - nd._w / 2 + pad + (span * i) / (numC - 1);
      }

      if (hasInt) {
        nd.children.forEach((c, i) => {
          if (!c) return;
          edges.push({
            key: `${nd.id}->${c.id}`,
            fromId: nd.id,
            toId: c.id,
            x1: anchorX(i),
            y1: nd._y + NODE_H / 2,
            x2: c._x,
            y2: c._y - NODE_H / 2,
          });
          collect(c);
        });
      } else if (showLeaves) {
        const leafY = nd._y + LEAF_OFFSET;
        const spread = Math.max(nd._w + 8, numC * 20);
        for (let i = 0; i < numC; i++) {
          const lx =
            numC === 1
              ? nd._x
              : nd._x - spread / 2 + 10 + ((spread - 20) * i) / (numC - 1);
          leaves.push({
            x1: anchorX(i),
            y1: nd._y + NODE_H / 2,
            lx,
            ly: leafY,
            size: LEAF_SIZE,
          });
        }
      }

      const keyCoords = [];
      if (nd.keys.length > 0) {
        const inner = nd._w - 14;
        const step = inner / nd.keys.length;
        const startX = nd._x - inner / 2 + step / 2;
        nd.keys.forEach((k, i) => {
          const kx = startX + i * step;
          keyCoords.push({ k, idx: i, x: kx, y: nd._y });
          let slotKey = String(k);
          let dup = 1;
          while (keyPos.has(slotKey)) {
            slotKey = `${k}#${dup++}`;
          }
          keyPos.set(slotKey, { k, x: kx, y: nd._y, nodeId: nd.id, idx: i });
        });
      }

      nodes.set(nd.id, {
        id: nd.id,
        x: nd._x,
        y: nd._y,
        w: nd._w,
        h: NODE_H,
        keys: nd.keys,
        keyCoords,
      });
    }

    collect(tree);

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    nodes.forEach((n) => {
      minX = Math.min(minX, n.x - n.w / 2);
      maxX = Math.max(maxX, n.x + n.w / 2);
      minY = Math.min(minY, n.y - n.h / 2);
      maxY = Math.max(maxY, n.y + n.h / 2);
    });
    if (showLeaves && leaves.length) {
      leaves.forEach((l) => {
        minX = Math.min(minX, l.lx - 10);
        maxX = Math.max(maxX, l.lx + 10);
        maxY = Math.max(maxY, l.ly + 12);
      });
    }

    const padX = 68;
    const padY = 58;
    return {
      nodes,
      edges,
      leaves,
      keyPos,
      bounds: {
        x: minX - padX,
        y: minY - padY,
        w: Math.max(480, maxX - minX + padX * 2),
        h: Math.max(260, maxY - minY + padY * 2),
      },
    };
  }

  function capsuleStyle(hl) {
    if (hl === 'invalid') return { fill: 'var(--red-soft)', stroke: 'var(--red)', sw: 2.1 };
    if (hl === 'amber') return { fill: 'var(--amber-soft)', stroke: 'var(--amber)', sw: 1.9 };
    if (hl === 'valid') return { fill: 'var(--green-soft)', stroke: 'var(--green)', sw: 1.9 };
    if (hl === 'active') return { fill: 'var(--blue-soft)', stroke: 'var(--blue)', sw: 1.9 };
    return { fill: 'var(--node-fill)', stroke: 'var(--node-stroke)', sw: 1.5 };
  }

  function keyFillColor(hl) {
    if (hl === 'invalid') return 'var(--red)';
    if (hl === 'amber') return 'var(--amber)';
    if (hl === 'valid') return 'var(--green)';
    if (hl === 'active') return 'var(--blue)';
    return 'var(--ink)';
  }

  function renderInterpolated(worldG, frameA, frameB, t, options = {}) {
    Core.clearSvg(worldG);
    const showLeaves = options.showLeaves !== false;
    const dataA = frameA?.data;
    const dataB = frameB?.data || dataA;
    if (!dataA && !dataB) return { x: 0, y: 0, w: 720, h: 320 };

    const layA = computeLayout(dataA?.tree, showLeaves);
    const layB = computeLayout(dataB?.tree, showLeaves);
    const activeData = t >= 0.5 ? dataB : dataA;
    const nodeHi = activeData.nodeHi || {};
    const nodeLabel = activeData.nodeLabel || {};
    const keyHi = activeData.keyHi || {};
    const edgeHi = activeData.edgeHi || {};

    if (!layA.nodes.size && !layB.nodes.size) {
      const txt = Core.svgEl('text', { x: 360, y: 160, class: 'svg-meta', 'font-size': 12.5 }, worldG);
      txt.textContent = 'Empty tree';
      return { x: 0, y: 0, w: 720, h: 320 };
    }

    const edgeG = Core.svgEl('g', {}, worldG);
    const leafG = Core.svgEl('g', {}, worldG);
    const nodeG = Core.svgEl('g', {}, worldG);
    const keyG = Core.svgEl('g', {}, worldG);

    const drawLeaves = (lay, op) => {
      if (op <= 0.02) return;
      const lg = Core.svgEl('g', { opacity: op.toFixed(3) }, leafG);
      lay.leaves.forEach((l) => {
        Core.svgEl(
          'line',
          {
            x1: l.x1.toFixed(2),
            y1: l.y1.toFixed(2),
            x2: l.lx.toFixed(2),
            y2: (l.ly - l.size / 2).toFixed(2),
            stroke: 'var(--edge-stroke)',
            'stroke-width': 1.15,
            'stroke-opacity': 0.55,
          },
          lg
        );
        Core.svgEl(
          'rect',
          {
            x: (l.lx - l.size / 2).toFixed(2),
            y: (l.ly - l.size / 2).toFixed(2),
            width: l.size,
            height: l.size,
            rx: 1.5,
            fill: 'var(--green)',
            opacity: 0.72,
          },
          lg
        );
      });
    };

    if (t <= 0.01) drawLeaves(layA, 1);
    else if (t >= 0.99) drawLeaves(layB, 1);
    else {
      drawLeaves(layA, 1 - t);
      drawLeaves(layB, t);
    }

    const allNodeIds = new Set([...layA.nodes.keys(), ...layB.nodes.keys()]);
    const liveNodes = new Map();
    allNodeIds.forEach((id) => {
      const a = layA.nodes.get(id);
      const b = layB.nodes.get(id);
      if (a && b) {
        liveNodes.set(id, {
          id,
          x: Core.lerp(a.x, b.x, t),
          y: Core.lerp(a.y, b.y, t),
          w: Core.lerp(a.w, b.w, t),
          h: a.h,
          opacity: 1,
          node: t >= 0.5 ? b : a,
        });
      } else if (b && !a) {
        liveNodes.set(id, {
          id,
          x: b.x,
          y: Core.lerp(b.y - 12, b.y, t),
          w: b.w,
          h: b.h,
          opacity: t,
          node: b,
        });
      } else if (a && !b) {
        liveNodes.set(id, {
          id,
          x: a.x,
          y: Core.lerp(a.y, a.y + 10, t),
          w: a.w,
          h: a.h,
          opacity: 1 - t,
          node: a,
        });
      }
    });

    const edgesA = new Map(layA.edges.map((e) => [e.key, e]));
    const edgesB = new Map(layB.edges.map((e) => [e.key, e]));
    const allEdges = new Set([...edgesA.keys(), ...edgesB.keys()]);
    allEdges.forEach((ek) => {
      const eA = edgesA.get(ek);
      const eB = edgesB.get(ek);
      let x1, y1, x2, y2, op = 1;
      if (eA && eB) {
        x1 = Core.lerp(eA.x1, eB.x1, t);
        y1 = Core.lerp(eA.y1, eB.y1, t);
        x2 = Core.lerp(eA.x2, eB.x2, t);
        y2 = Core.lerp(eA.y2, eB.y2, t);
      } else if (eB) {
        x1 = eB.x1; y1 = eB.y1; x2 = eB.x2; y2 = eB.y2;
        op = t;
      } else {
        x1 = eA.x1; y1 = eA.y1; x2 = eA.x2; y2 = eA.y2;
        op = 1 - t;
      }
      if (op <= 0.02) return;
      const hi = edgeHi[ek];
      Core.svgEl(
        'line',
        {
          x1: x1.toFixed(2),
          y1: y1.toFixed(2),
          x2: x2.toFixed(2),
          y2: y2.toFixed(2),
          stroke: hi === 'active' ? 'var(--blue)' : hi === 'invalid' ? 'var(--red)' : 'var(--edge-stroke)',
          'stroke-width': hi ? 2.1 : 1.4,
          'stroke-opacity': (op * (hi ? 0.92 : 0.8)).toFixed(3),
          'stroke-linecap': 'round',
        },
        edgeG
      );
    });

    const staticRender = t <= 0.01 || t >= 0.99;
    liveNodes.forEach((ln) => {
      if (ln.opacity <= 0.02) return;
      const hl = nodeHi[ln.id];
      const st = capsuleStyle(hl);
      const g = Core.svgEl('g', { opacity: ln.opacity.toFixed(3) }, nodeG);

      Core.svgEl(
        'rect',
        {
          x: (ln.x - ln.w / 2).toFixed(2),
          y: (ln.y - ln.h / 2).toFixed(2),
          width: ln.w.toFixed(2),
          height: ln.h,
          rx: 5,
          fill: st.fill,
          stroke: st.stroke,
          'stroke-width': st.sw,
        },
        g
      );

      const kLen = ln.node.keys.length;
      if (kLen === 0) {
        const emptyTxt = Core.svgEl(
          'text',
          { x: ln.x.toFixed(2), y: (ln.y + 0.5).toFixed(2), class: 'svg-key', fill: 'var(--red)' },
          g
        );
        emptyTxt.textContent = '∅';
      } else {
        const inner = ln.w - 14;
        const step = inner / kLen;
        for (let i = 1; i < kLen; i++) {
          const sx = ln.x - inner / 2 + i * step;
          Core.svgEl(
            'line',
            {
              x1: sx.toFixed(2),
              y1: (ln.y - ln.h / 2 + 5).toFixed(2),
              x2: sx.toFixed(2),
              y2: (ln.y + ln.h / 2 - 5).toFixed(2),
              stroke: 'var(--border-strong)',
              'stroke-width': 1,
            },
            g
          );
        }
        if (staticRender) {
          ln.node.keyCoords.forEach((kc) => {
            const kh = keyHi[`${ln.id}:${kc.idx}`];
            const txt = Core.svgEl(
              'text',
              { x: kc.x.toFixed(2), y: (kc.y + 0.5).toFixed(2), class: 'svg-key', fill: keyFillColor(kh) },
              g
            );
            txt.textContent = String(kc.k);
          });
        }
      }
    });

    if (!staticRender) {
      const allKeys = new Set([...layA.keyPos.keys(), ...layB.keyPos.keys()]);
      allKeys.forEach((slotKey) => {
        const pA = layA.keyPos.get(slotKey);
        const pB = layB.keyPos.get(slotKey);
        const kLabel = String((pB || pA).k);
        if (pA && pB) {
          const dist = Math.hypot(pB.x - pA.x, pB.y - pA.y);
          const movedFar = dist > 26;
          const dy = pB.y - pA.y;
          const arcLift = movedFar ? (dy < -10 ? -26 : dy > 10 ? 20 : -16) : 0;
          const mid = { x: (pA.x + pB.x) / 2, y: (pA.y + pB.y) / 2 + arcLift };
          const cur = Core.quadBezier(pA, mid, pB, t);

          const bHi = keyHi[`${pB.nodeId}:${pB.idx}`];
          const trailColor = bHi === 'amber' ? 'var(--amber)' : 'var(--blue)';

          if (movedFar) {
            Core.svgEl(
              'path',
              {
                d: `M ${pA.x.toFixed(1)} ${pA.y.toFixed(1)} Q ${mid.x.toFixed(1)} ${mid.y.toFixed(1)} ${pB.x.toFixed(1)} ${pB.y.toFixed(1)}`,
                fill: 'none',
                stroke: trailColor,
                'stroke-width': 1.4,
                'stroke-dasharray': '3 3',
                opacity: (Math.sin(t * Math.PI) * 0.75).toFixed(3),
              },
              keyG
            );
          }

          const kt = Core.svgEl(
            'text',
            {
              x: cur.x.toFixed(2),
              y: (cur.y + 0.5).toFixed(2),
              class: 'svg-key',
              fill: movedFar ? trailColor : keyFillColor(bHi),
            },
            keyG
          );
          kt.textContent = kLabel;
        } else if (pB && !pA) {
          const cy = Core.lerp(pB.y - 26, pB.y, t);
          const kt = Core.svgEl(
            'text',
            { x: pB.x.toFixed(2), y: (cy + 0.5).toFixed(2), class: 'svg-key', fill: 'var(--blue)', opacity: t.toFixed(3) },
            keyG
          );
          kt.textContent = kLabel;
        } else if (pA && !pB) {
          const cy = Core.lerp(pA.y, pA.y + 16, t);
          const kt = Core.svgEl(
            'text',
            { x: pA.x.toFixed(2), y: (cy + 0.5).toFixed(2), class: 'svg-key', fill: 'var(--red)', opacity: (1 - t).toFixed(3) },
            keyG
          );
          kt.textContent = kLabel;
        }
      });
    }

    return {
      x: Core.lerp(layA.bounds.x, layB.bounds.x, t),
      y: Core.lerp(layA.bounds.y, layB.bounds.y, t),
      w: Core.lerp(layA.bounds.w, layB.bounds.w, t),
      h: Core.lerp(layA.bounds.h, layB.bounds.h, t),
    };
  }

  function computeUnifiedBounds(frames, showLeaves = true) {
    if (!frames || !frames.length) return { x: -360, y: -40, w: 720, h: 320 };
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    let found = false;
    frames.forEach((f) => {
      if (!f?.data?.tree) return;
      const b = computeLayout(f.data.tree, showLeaves).bounds;
      minX = Math.min(minX, b.x);
      maxX = Math.max(maxX, b.x + b.w);
      minY = Math.min(minY, b.y);
      maxY = Math.max(maxY, b.y + b.h);
      found = true;
    });
    if (!found) return { x: -360, y: -40, w: 720, h: 320 };
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
  }

  NS.Tree24 = {
    PRESETS,
    mk,
    cloneTree,
    countKeysAndDepth,
    toInorderKeys,
    recordInsert,
    recordDelete,
    recordSearch,
    snapshot,
    computeUnifiedBounds,
    renderInterpolated,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = NS.Tree24;
  }
})(typeof window !== 'undefined' ? window : globalThis);
