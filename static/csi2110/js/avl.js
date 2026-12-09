(function (root) {
  'use strict';

  const NS = (root.AlgoStudio = root.AlgoStudio || {});
  const Core = NS.Core || (typeof require !== 'undefined' ? require('./core.js') : null);

  let _uid = 1;
  function nextId() {
    return 'avl_' + _uid++;
  }

  function makeNode(key, left = null, right = null, id = null) {
    return { id: id || nextId(), key, left, right, h: 0, bf: 0 };
  }

  function cloneTree(node) {
    if (!node) return null;
    return {
      id: node.id,
      key: node.key,
      left: cloneTree(node.left),
      right: cloneTree(node.right),
      h: node.h,
      bf: node.bf,
    };
  }

  function recomputeHeights(node) {
    if (!node) return -1;
    const hl = recomputeHeights(node.left);
    const hr = recomputeHeights(node.right);
    node.h = 1 + Math.max(hl, hr);
    node.bf = hr - hl; // CSI 2110 convention: h_R - h_L
    return node.h;
  }

  function collectNodes(node, out = []) {
    if (!node) return out;
    collectNodes(node.left, out);
    out.push(node);
    collectNodes(node.right, out);
    return out;
  }

  function findImbalancedIds(node, set = new Set()) {
    if (!node) return set;
    if (Math.abs(node.bf) >= 2) set.add(node.id);
    findImbalancedIds(node.left, set);
    findImbalancedIds(node.right, set);
    return set;
  }

  function treeToInorderKeys(node, out = []) {
    if (!node) return out;
    treeToInorderKeys(node.left, out);
    out.push(node.key);
    treeToInorderKeys(node.right, out);
    return out;
  }

  function isValidAVL(node) {
    if (!node) return true;
    recomputeHeights(node);
    const nodes = collectNodes(node, []);
    for (let i = 1; i < nodes.length; i++) {
      if (nodes[i - 1].key >= nodes[i].key) return false;
    }
    return findImbalancedIds(node).size === 0;
  }

  function buildFromSpec(spec) {
    if (!spec) return null;
    if (typeof spec === 'number') {
      const n = makeNode(spec);
      recomputeHeights(n);
      return n;
    }
    const [k, l, r] = spec;
    const n = makeNode(k, buildFromSpec(l), buildFromSpec(r));
    recomputeHeights(n);
    return n;
  }

  const PRESETS = {
    problem51: {
      name: 'Problem 5.1 (12-node AVL)',
      description: 'Try Insert 41 (RL double rotation) or Delete 85 (LL + cascading LR double rotation).',
      suggestedInsert: 41,
      suggestedDelete: 85,
      build: () =>
        buildFromSpec([
          50,
          [25, [15, 10, null], [35, 30, [40, null, 42]]],
          [75, [65, 60, null], 85],
        ]),
    },
    empty: {
      name: 'Empty Tree',
      description: 'Insert keys to build a tree from scratch.',
      suggestedInsert: 50,
      suggestedDelete: 50,
      build: () => null,
    },
  };

  function rotateLeft(z) {
    const y = z.right;
    const t = y.left;
    y.left = z;
    z.right = t;
    return y;
  }

  function rotateRight(z) {
    const y = z.left;
    const t = y.right;
    y.right = z;
    z.left = t;
    return y;
  }

  function replaceChild(parent, oldChild, newChild, rootRef) {
    if (!parent) {
      rootRef.root = newChild;
    } else if (parent.left === oldChild) {
      parent.left = newChild;
    } else {
      parent.right = newChild;
    }
  }

  function getParentOf(rootNode, targetId) {
    if (!rootNode || rootNode.id === targetId) return null;
    const stack = [rootNode];
    while (stack.length) {
      const curr = stack.pop();
      if (curr.left && curr.left.id === targetId) return curr;
      if (curr.right && curr.right.id === targetId) return curr;
      if (curr.left) stack.push(curr.left);
      if (curr.right) stack.push(curr.right);
    }
    return null;
  }

  function getHeight(n) {
    return n ? n.h : -1;
  }

  function snapshot(rootNode, opts) {
    recomputeHeights(rootNode);
    const imbalanced = Array.from(findImbalancedIds(rootNode));
    const treeCopy = cloneTree(rootNode);
    return {
      pill: opts.pill || 'Step',
      title: opts.title || '',
      caption: opts.caption || '',
      state: opts.state || (imbalanced.length ? 'invalid' : 'valid'),
      badgeText:
        opts.badgeText ||
        (imbalanced.length
          ? `INVALID — ${imbalanced.length} node${imbalanced.length > 1 ? 's' : ''} with |bf| ≥ 2`
          : 'VALID AVL TREE'),
      data: {
        tree: treeCopy,
        highlights: opts.highlights || {}, // { [nodeId]: 'active' | 'invalid' | 'amber' | 'valid' }
        roles: opts.roles || {}, // { [nodeId]: 'z' | 'y' | 'x' | 'a' | 'b' | 'c' | ... }
        edgeHighlights: opts.edgeHighlights || {}, // { [`${parentId}->${childId}`]: 'active' | 'invalid' | 'amber' | 'valid' }
        imbalancedIds: imbalanced,
        trinode: opts.trinode || null, // { z, y, x, a, b, c, rotCase, stage }
        metrics: collectNodes(treeCopy, []).map((n) => ({
          id: n.id,
          key: n.key,
          h: n.h,
          bf: n.bf,
          imbalanced: Math.abs(n.bf) >= 2,
        })),
      },
    };
  }

  function pickYX(z, isDeletion) {
    const hl = getHeight(z.left);
    const hr = getHeight(z.right);
    const ySide = hr > hl ? 'R' : 'L';
    const y = ySide === 'R' ? z.right : z.left;
    const yhl = getHeight(y.left);
    const yhr = getHeight(y.right);
    let xSide;
    if (yhl === yhr && isDeletion) {
      // Deletion tie-breaker: prefer single rotation (same side as y)
      xSide = ySide;
    } else {
      xSide = yhr > yhl ? 'R' : 'L';
    }
    const x = xSide === 'R' ? y.right : y.left;
    const rotCase = ySide + xSide; // 'LL' | 'RR' | 'LR' | 'RL'

    let a, b, c;
    if (rotCase === 'LL') {
      a = x; b = y; c = z;
    } else if (rotCase === 'RR') {
      a = z; b = y; c = x;
    } else if (rotCase === 'LR') {
      a = y; b = x; c = z;
    } else {
      a = z; b = x; c = y;
    }
    return { z, y, x, a, b, c, rotCase };
  }

  function performRestructureFrames(rootRef, z, frames, isDeletion, fixIndex) {
    const info = pickYX(z, isDeletion);
    const { y, x, a, b, c, rotCase } = info;
    const trinodeMeta = {
      z: z.key, y: y.key, x: x.key,
      a: a.key, b: b.key, c: c.key,
      rotCase,
      stage: 'identify',
    };

    const roles = {
      [z.id]: `z/${z === a ? 'a' : z === b ? 'b' : 'c'}`,
      [y.id]: `y/${y === a ? 'a' : y === b ? 'b' : 'c'}`,
      [x.id]: `x/${x === a ? 'a' : x === b ? 'b' : 'c'}`,
    };
    const highlights = {
      [z.id]: 'invalid',
      [y.id]: 'amber',
      [x.id]: 'amber',
    };
    const edgeHighlights = {
      [`${z.id}->${y.id}`]: 'invalid',
      [`${y.id}->${x.id}`]: 'amber',
    };

    const isDouble = rotCase === 'LR' || rotCase === 'RL';
    const prefix = fixIndex > 1 ? `Cascade #${fixIndex}: ` : '';

    frames.push(
      snapshot(rootRef.root, {
        pill: `${prefix}Identify (${rotCase})`,
        title: `${prefix}Trinode Restructuring — ${rotCase} ${isDouble ? 'Double' : 'Single'} Rotation`,
        caption: `Lowest unbalanced ancestor is <strong>z = ${z.key}</strong> (<code>bf = ${z.bf > 0 ? '+' : ''}${z.bf}</code>). Taller child <strong>y = ${y.key}</strong>, grandchild <strong>x = ${x.key}</strong>. Inorder: <code>(a, b, c) = (${a.key}, ${b.key}, ${c.key})</code>. ${
          isDouble
            ? `Double rotation runs in <strong>2 explicit single rotations</strong> so you can inspect the intermediate state!`
            : `Single rotation lifts <strong>b = ${b.key}</strong> above <strong>${a.key}</strong> and <strong>${c.key}</strong>.`
        }`,
        state: 'invalid',
        badgeText: `INVALID — ${rotCase} CASE AT z = ${z.key}`,
        highlights,
        roles,
        edgeHighlights,
        trinode: trinodeMeta,
      })
    );

    const parentZ = getParentOf(rootRef.root, z.id);

    if (rotCase === 'LL') {
      const newSub = rotateRight(z);
      replaceChild(parentZ, z, newSub, rootRef);
      recomputeHeights(rootRef.root);
      const stillImb = findImbalancedIds(rootRef.root).size > 0;
      frames.push(
        snapshot(rootRef.root, {
          pill: `${prefix}Right-Rotate(${z.key})`,
          title: `${prefix}Right Rotation at z = ${z.key} Complete`,
          caption: `<strong>${b.key}</strong> rotated up to become the subtree root with children <strong>${a.key}</strong> and <strong>${c.key}</strong>.${
            stillImb
              ? ` Subtree height dropped by 1 — <strong>check ancestors above!</strong> An upper ancestor is now imbalanced (deletion cascade!).`
              : ` Subtree balance restored (<code>|bf| ≤ 1</code> everywhere).`
          }`,
          state: stillImb ? 'invalid' : 'valid',
          badgeText: stillImb ? 'CASCADE — ANCESTOR NOW IMBALANCED' : 'VALID AVL TREE',
          highlights: { [b.id]: 'valid', [a.id]: 'active', [c.id]: 'active' },
          roles: { [b.id]: 'b', [a.id]: 'a', [c.id]: 'c' },
          trinode: { ...trinodeMeta, stage: 'done' },
        })
      );
      return newSub;
    }

    if (rotCase === 'RR') {
      const newSub = rotateLeft(z);
      replaceChild(parentZ, z, newSub, rootRef);
      recomputeHeights(rootRef.root);
      const stillImb = findImbalancedIds(rootRef.root).size > 0;
      frames.push(
        snapshot(rootRef.root, {
          pill: `${prefix}Left-Rotate(${z.key})`,
          title: `${prefix}Left Rotation at z = ${z.key} Complete`,
          caption: `<strong>${b.key}</strong> rotated up to become the subtree root with children <strong>${a.key}</strong> and <strong>${c.key}</strong>.${
            stillImb
              ? ` Subtree height dropped by 1 — <strong>check ancestors above!</strong> An upper ancestor is now imbalanced.`
              : ` Subtree balance restored (<code>|bf| ≤ 1</code> everywhere).`
          }`,
          state: stillImb ? 'invalid' : 'valid',
          badgeText: stillImb ? 'CASCADE — ANCESTOR NOW IMBALANCED' : 'VALID AVL TREE',
          highlights: { [b.id]: 'valid', [a.id]: 'active', [c.id]: 'active' },
          roles: { [b.id]: 'b', [a.id]: 'a', [c.id]: 'c' },
          trinode: { ...trinodeMeta, stage: 'done' },
        })
      );
      return newSub;
    }

    if (rotCase === 'LR') {
      // STAGE 1: Left-rotate at y (EXPLICIT INTERMEDIARY INVALID STATE!)
      z.left = rotateLeft(y);
      recomputeHeights(rootRef.root);
      frames.push(
        snapshot(rootRef.root, {
          pill: `${prefix}Step 1/2: L-Rot(${y.key})`,
          title: `${prefix}Double Rotation Stage 1/2 — Left-Rotate at y = ${y.key} (Still Invalid!)`,
          caption: `<strong>Intermediate invalid state!</strong> Rotating left at <strong>${y.key}</strong> straightens the LR zigzag into an <strong>LL chain</strong> (<code>${z.key} → ${x.key} → ${y.key}</code>). Notice <strong>z = ${z.key}</strong> STILL has <code>bf = ${z.bf}</code> — now ready for a single Right-Rotation at <strong>${z.key}</strong>.`,
          state: 'invalid',
          badgeText: `INTERMEDIATE INVALID — STAGE 1/2 (NOW LL AT ${z.key})`,
          highlights: { [z.id]: 'invalid', [x.id]: 'amber', [y.id]: 'amber' },
          roles: { [z.id]: 'z/c', [x.id]: 'b', [y.id]: 'a' },
          edgeHighlights: { [`${z.id}->${x.id}`]: 'invalid', [`${x.id}->${y.id}`]: 'amber' },
          trinode: { ...trinodeMeta, stage: 'mid' },
        })
      );

      // STAGE 2: Right-rotate at z
      const newSub = rotateRight(z);
      replaceChild(parentZ, z, newSub, rootRef);
      recomputeHeights(rootRef.root);
      const stillImb = findImbalancedIds(rootRef.root).size > 0;
      frames.push(
        snapshot(rootRef.root, {
          pill: `${prefix}Step 2/2: R-Rot(${z.key})`,
          title: `${prefix}Double Rotation Stage 2/2 — Right-Rotate at z = ${z.key}`,
          caption: `<strong>${b.key}</strong> rises to the subtree root with left child <strong>${a.key}</strong> and right child <strong>${c.key}</strong>.${
            stillImb
              ? ` Subtree height dropped by 1 — checking higher ancestors for cascading imbalance.`
              : ` All balance factors are now in <code>{-1, 0, +1}</code>!`
          }`,
          state: stillImb ? 'invalid' : 'valid',
          badgeText: stillImb ? 'CASCADE — ANCESTOR NOW IMBALANCED' : 'VALID AVL TREE',
          highlights: { [b.id]: 'valid', [a.id]: 'active', [c.id]: 'active' },
          roles: { [b.id]: 'b', [a.id]: 'a', [c.id]: 'c' },
          trinode: { ...trinodeMeta, stage: 'done' },
        })
      );
      return newSub;
    }

    // RL Case
    // STAGE 1: Right-rotate at y (EXPLICIT INTERMEDIARY INVALID STATE!)
    z.right = rotateRight(y);
    recomputeHeights(rootRef.root);
    frames.push(
      snapshot(rootRef.root, {
        pill: `${prefix}Step 1/2: R-Rot(${y.key})`,
        title: `${prefix}Double Rotation Stage 1/2 — Right-Rotate at y = ${y.key} (Still Invalid!)`,
        caption: `<strong>Intermediate invalid state!</strong> Rotating right at <strong>${y.key}</strong> straightens the RL zigzag into an <strong>RR chain</strong> (<code>${z.key} → ${x.key} → ${y.key}</code>). Notice <strong>z = ${z.key}</strong> STILL has <code>bf = +${z.bf}</code> — now ready for a single Left-Rotation at <strong>${z.key}</strong>.`,
        state: 'invalid',
        badgeText: `INTERMEDIATE INVALID — STAGE 1/2 (NOW RR AT ${z.key})`,
        highlights: { [z.id]: 'invalid', [x.id]: 'amber', [y.id]: 'amber' },
        roles: { [z.id]: 'z/a', [x.id]: 'b', [y.id]: 'c' },
        edgeHighlights: { [`${z.id}->${x.id}`]: 'invalid', [`${x.id}->${y.id}`]: 'amber' },
        trinode: { ...trinodeMeta, stage: 'mid' },
      })
    );

    // STAGE 2: Left-rotate at z
    const newSub = rotateLeft(z);
    replaceChild(parentZ, z, newSub, rootRef);
    recomputeHeights(rootRef.root);
    const stillImb = findImbalancedIds(rootRef.root).size > 0;
    frames.push(
      snapshot(rootRef.root, {
        pill: `${prefix}Step 2/2: L-Rot(${z.key})`,
        title: `${prefix}Double Rotation Stage 2/2 — Left-Rotate at z = ${z.key}`,
        caption: `<strong>${b.key}</strong> rises to the subtree root with left child <strong>${a.key}</strong> and right child <strong>${c.key}</strong>.${
          stillImb
            ? ` Subtree height dropped by 1 — checking higher ancestors for cascading imbalance.`
            : ` Subtree height restored, so every ancestor above returns to <code>|bf| ≤ 1</code> immediately!`
        }`,
        state: stillImb ? 'invalid' : 'valid',
        badgeText: stillImb ? 'CASCADE — ANCESTOR NOW IMBALANCED' : 'VALID AVL TREE',
        highlights: { [b.id]: 'valid', [a.id]: 'active', [c.id]: 'active' },
        roles: { [b.id]: 'b', [a.id]: 'a', [c.id]: 'c' },
        trinode: { ...trinodeMeta, stage: 'done' },
      })
    );
    return newSub;
  }

  function recordInsert(startRoot, key) {
    const frames = [];
    const rootRef = { root: cloneTree(startRoot) };
    recomputeHeights(rootRef.root);

    if (!rootRef.root) {
      frames.push(
        snapshot(null, {
          pill: 'Start',
          title: `Insert ${key} into empty tree`,
          caption: `Tree is empty. Inserting <strong>${key}</strong> creates the root node with <code>h = 0, bf = 0</code>.`,
          state: 'transition',
          badgeText: 'EMPTY TREE',
        })
      );
      const created = makeNode(key);
      rootRef.root = created;
      recomputeHeights(rootRef.root);
      frames.push(
        snapshot(rootRef.root, {
          pill: `Insert ${key}`,
          title: `Inserted ${key} as root`,
          caption: `<strong>${key}</strong> is now the root (<code>h = 0, bf = 0</code>).`,
          state: 'valid',
          highlights: { [created.id]: 'valid' },
        })
      );
      return { frames, finalTree: cloneTree(rootRef.root) };
    }

    frames.push(
      snapshot(rootRef.root, {
        pill: 'Start',
        title: `Start — Insert ${key}`,
        caption: `Begin BST search for <strong>${key}</strong> from root <strong>${rootRef.root.key}</strong>. All nodes currently satisfy <code>|bf| ≤ 1</code>.`,
        state: 'valid',
      })
    );

    const path = [];
    const edgeHi = {};
    const nodeHi = {};
    let curr = rootRef.root;
    let parent = null;
    let dir = null;

    while (curr) {
      path.push(curr);
      nodeHi[curr.id] = 'active';
      if (key === curr.key) {
        frames.push(
          snapshot(rootRef.root, {
            pill: 'Duplicate',
            title: `Key ${key} already exists`,
            caption: `Found existing key <strong>${key}</strong> — duplicates are ignored in a BST/AVL map.`,
            state: 'valid',
            highlights: { ...nodeHi, [curr.id]: 'amber' },
            edgeHighlights: { ...edgeHi },
          })
        );
        return { frames, finalTree: cloneTree(rootRef.root) };
      }
      const goLeft = key < curr.key;
      const next = goLeft ? curr.left : curr.right;
      if (next) {
        edgeHi[`${curr.id}->${next.id}`] = 'active';
      }
      parent = curr;
      dir = goLeft ? 'left' : 'right';
      curr = next;
    }

    frames.push(
      snapshot(rootRef.root, {
        pill: 'Search Path',
        title: `BST Search Reaches Leaf Slot Under ${parent.key}`,
        caption: `Followed comparisons along <code>${path.map((n) => n.key).join(' → ')}</code>. Since <strong>${key} ${
          dir === 'left' ? '<' : '>'
        } ${parent.key}</strong>, attach <strong>${key}</strong> as the <strong>${dir} child</strong> of <strong>${parent.key}</strong>.`,
        state: 'transition',
        badgeText: 'SEARCHING INSERT SLOT',
        highlights: { ...nodeHi },
        edgeHighlights: { ...edgeHi },
      })
    );

    // Raw BST insert (Intermediary state — potentially INVALID!)
    const newNode = makeNode(key);
    if (dir === 'left') parent.left = newNode;
    else parent.right = newNode;
    recomputeHeights(rootRef.root);

    const imbalancedAncestors = [];
    for (let i = path.length - 1; i >= 0; i--) {
      if (Math.abs(path[i].bf) >= 2) imbalancedAncestors.push(path[i]);
    }

    if (imbalancedAncestors.length === 0) {
      frames.push(
        snapshot(rootRef.root, {
          pill: `Insert ${key}`,
          title: `Inserted ${key} — Tree Stays Balanced!`,
          caption: `Updated heights along <code>${path.map((n) => n.key).join(' → ')}</code>. Every ancestor maintains <code>|bf| ≤ 1</code>, so no rotation is needed.`,
          state: 'valid',
          highlights: { [newNode.id]: 'valid' },
          edgeHighlights: { [`${parent.id}->${newNode.id}`]: 'valid' },
        })
      );
      return { frames, finalTree: cloneTree(rootRef.root) };
    }

    // INVALID RAW INSERT STATE — pause-worthy!
    const imbListStr = imbalancedAncestors
      .map((n) => `<code>${n.key} (${n.bf > 0 ? '+' : ''}${n.bf})</code>`)
      .join(', ');
    const rawHi = { [newNode.id]: 'active' };
    imbalancedAncestors.forEach((n) => (rawHi[n.id] = 'invalid'));

    frames.push(
      snapshot(rootRef.root, {
        pill: 'IMBALANCED!',
        title: `BST Insert ${key} Violates AVL Invariant!`,
        caption: `<strong>Unbalanced state (before repair):</strong> Recomputing heights upward reveals ${
          imbalancedAncestors.length
        } temporarily imbalanced ancestor(s): ${imbListStr}. We repair the <strong>lowest</strong> one first (<strong>z = ${
          imbalancedAncestors[0].key
        }</strong>).`,
        state: 'invalid',
        badgeText: `INVARIANT BROKEN — ${imbalancedAncestors.length} IMBALANCED ANCESTOR${
          imbalancedAncestors.length > 1 ? 'S' : ''
        }`,
        highlights: rawHi,
        edgeHighlights: { [`${parent.id}->${newNode.id}`]: 'active' },
      })
    );

    // Perform single or 2-stage double rotation at the lowest unbalanced ancestor z
    performRestructureFrames(rootRef, imbalancedAncestors[0], frames, false, 1);

    return { frames, finalTree: cloneTree(rootRef.root) };
  }

  function recordDelete(startRoot, key, replacementMode = 'predecessor') {
    const frames = [];
    const rootRef = { root: cloneTree(startRoot) };
    recomputeHeights(rootRef.root);

    if (!rootRef.root) {
      frames.push(
        snapshot(null, {
          pill: 'Empty',
          title: 'Tree is empty',
          caption: 'Nothing to delete.',
          state: 'valid',
        })
      );
      return { frames, finalTree: null };
    }

    frames.push(
      snapshot(rootRef.root, {
        pill: 'Start',
        title: `Start — Delete ${key}`,
        caption: `Search for <strong>${key}</strong>. Unlike insertion, AVL deletion can shrink subtree height and <strong>cascade rotations up to the root</strong>.`,
        state: 'valid',
      })
    );

    const path = [];
    const edgeHi = {};
    const nodeHi = {};
    let curr = rootRef.root;

    while (curr && curr.key !== key) {
      path.push(curr);
      nodeHi[curr.id] = 'active';
      const next = key < curr.key ? curr.left : curr.right;
      if (next) edgeHi[`${curr.id}->${next.id}`] = 'active';
      curr = next;
    }

    if (!curr) {
      frames.push(
        snapshot(rootRef.root, {
          pill: 'Not Found',
          title: `Key ${key} not in tree`,
          caption: `Search reached a null pointer without finding <strong>${key}</strong>.`,
          state: 'valid',
          highlights: nodeHi,
          edgeHighlights: edgeHi,
        })
      );
      return { frames, finalTree: cloneTree(rootRef.root) };
    }

    nodeHi[curr.id] = 'invalid';
    frames.push(
      snapshot(rootRef.root, {
        pill: `Found ${key}`,
        title: `Located ${key}`,
        caption:
          curr.left && curr.right
            ? `<strong>${key}</strong> has <strong>two children</strong>. We locate its inorder ${replacementMode}, copy its key up, and delete the lower node.`
            : curr.left || curr.right
            ? `<strong>${key}</strong> has <strong>one child</strong> (${(curr.left || curr.right).key}). We bypass <strong>${key}</strong> and link its child directly to its parent.`
            : `<strong>${key}</strong> is a <strong>leaf</strong>. Remove it directly and check balance factors upward.`,
        state: 'transition',
        badgeText: `TARGET FOUND: ${key}`,
        highlights: { ...nodeHi },
        edgeHighlights: { ...edgeHi },
      })
    );

    let checkPath = [...path];

    if (curr.left && curr.right) {
      // Two-child deletion: find inorder predecessor or successor
      const target = curr;
      checkPath.push(target);
      let rep;
      if (replacementMode === 'successor') {
        rep = target.right;
        while (rep.left) {
          checkPath.push(rep);
          rep = rep.left;
        }
      } else {
        rep = target.left;
        while (rep.right) {
          checkPath.push(rep);
          rep = rep.right;
        }
      }

      frames.push(
        snapshot(rootRef.root, {
          pill: 'Find Replacement',
          title: `Inorder ${replacementMode === 'successor' ? 'Successor' : 'Predecessor'} is ${rep.key}`,
          caption: `<strong>${rep.key}</strong> is the inorder ${replacementMode} of <strong>${target.key}</strong>. Next: copy <strong>${rep.key}</strong> into <strong>${target.key}</strong>'s node (temporarily duplicating ${rep.key}!).`,
          state: 'transition',
          badgeText: `REPLACEMENT: ${rep.key}`,
          highlights: { [target.id]: 'invalid', [rep.id]: 'amber' },
          roles: { [target.id]: 'delete', [rep.id]: replacementMode === 'successor' ? 'succ' : 'pred' },
        })
      );

      // INTERMEDIARY INVALID BST STATE: duplicate key present before removing lower node!
      const oldTargetKey = target.key;
      target.key = rep.key;
      frames.push(
        snapshot(rootRef.root, {
          pill: 'Copy Key (Dup!)',
          title: `Copied ${rep.key} Up — Temporary Duplicate Key!`,
          caption: `<strong>Intermediary invalid BST state:</strong> <strong>${rep.key}</strong> replaced <strong>${oldTargetKey}</strong>, so <strong>${rep.key}</strong> momentarily appears twice. Next: remove the lower node (which has at most one child).`,
          state: 'invalid',
          badgeText: `INTERMEDIATE — DUPLICATE KEY ${rep.key}`,
          highlights: { [target.id]: 'amber', [rep.id]: 'invalid' },
          roles: { [target.id]: 'updated', [rep.id]: 'remove' },
        })
      );

      // Splice out rep
      const repParent = checkPath[checkPath.length - 1];
      const repChild = rep.left || rep.right;
      replaceChild(repParent, rep, repChild, rootRef);
    } else {
      // 0 or 1 child
      const parent = path.length ? path[path.length - 1] : null;
      const child = curr.left || curr.right;
      replaceChild(parent, curr, child, rootRef);
    }

    recomputeHeights(rootRef.root);

    if (!rootRef.root) {
      frames.push(
        snapshot(null, {
          pill: 'Empty',
          title: `Deleted ${key} — Tree is now empty`,
          caption: `Removed the last node in the tree.`,
          state: 'valid',
        })
      );
      return { frames, finalTree: null };
    }

    // Check raw post-deletion state
    const initialImb = Array.from(findImbalancedIds(rootRef.root));
    if (initialImb.length === 0) {
      frames.push(
        snapshot(rootRef.root, {
          pill: 'Done',
          title: `Deleted ${key} — Tree Remains Balanced!`,
          caption: `Heights updated along the ancestor path. Every node maintains <code>|bf| ≤ 1</code>.`,
          state: 'valid',
        })
      );
      return { frames, finalTree: cloneTree(rootRef.root) };
    }

    // Show raw post-deletion imbalanced state
    const rawHi = {};
    initialImb.forEach((id) => (rawHi[id] = 'invalid'));
    frames.push(
      snapshot(rootRef.root, {
        pill: 'IMBALANCED!',
        title: `Post-Deletion State Violates AVL Invariant!`,
        caption: `<strong>Unbalanced state (before repair):</strong> Removing the node dropped subtree height and caused <code>|bf| = 2</code>. Walk upward from the deletion point to rebalance every unbalanced ancestor.`,
        state: 'invalid',
        badgeText: `INVARIANT BROKEN — WALKING UP TO REBALANCE`,
        highlights: rawHi,
      })
    );

    // Walk upward from lowest ancestor to root, repairing EVERY imbalance (cascading!)
    let fixCount = 0;
    for (let i = checkPath.length - 1; i >= 0; i--) {
      const anc = checkPath[i];
      recomputeHeights(rootRef.root);
      if (Math.abs(anc.bf) >= 2) {
        fixCount++;
        performRestructureFrames(rootRef, anc, frames, true, fixCount);
      }
    }

    return { frames, finalTree: cloneTree(rootRef.root) };
  }

  function recordSearch(startRoot, key) {
    const frames = [];
    const rootCopy = cloneTree(startRoot);
    recomputeHeights(rootCopy);
    if (!rootCopy) {
      frames.push(snapshot(null, { pill: 'Empty', title: 'Tree is empty', caption: `Key ${key} not found.`, state: 'valid' }));
      return { frames, finalTree: null };
    }
    const nodeHi = {};
    const edgeHi = {};
    let curr = rootCopy;
    let step = 0;
    while (curr) {
      step++;
      nodeHi[curr.id] = 'active';
      if (curr.key === key) {
        frames.push(
          snapshot(rootCopy, {
            pill: `Found ${key}`,
            title: `Found ${key} in ${step} comparison${step > 1 ? 's' : ''}`,
            caption: `<code>${key} == ${curr.key}</code> — Search succeeds in <code>O(log n)</code>!`,
            state: 'valid',
            highlights: { ...nodeHi, [curr.id]: 'valid' },
            edgeHighlights: { ...edgeHi },
          })
        );
        return { frames, finalTree: cloneTree(rootCopy) };
      }
      const goLeft = key < curr.key;
      const next = goLeft ? curr.left : curr.right;
      frames.push(
        snapshot(rootCopy, {
          pill: `Check ${curr.key}`,
          title: `Compare ${key} with ${curr.key}`,
          caption: `<code>${key} ${goLeft ? '<' : '>'} ${curr.key}</code> → go <strong>${goLeft ? 'left' : 'right'}</strong>${
            next ? ` to <strong>${next.key}</strong>.` : ` (null — key not present).`
          }`,
          state: 'transition',
          badgeText: `SEARCHING FOR ${key}`,
          highlights: { ...nodeHi },
          edgeHighlights: { ...edgeHi },
        })
      );
      if (next) edgeHi[`${curr.id}->${next.id}`] = 'active';
      curr = next;
    }
    frames.push(
      snapshot(rootCopy, {
        pill: 'Not Found',
        title: `${key} Not Found`,
        caption: `Reached an external null leaf after ${step} comparison${step > 1 ? 's' : ''}.`,
        state: 'valid',
        highlights: nodeHi,
        edgeHighlights: edgeHi,
      })
    );
    return { frames, finalTree: cloneTree(rootCopy) };
  }

  // =========================================================================
  // Clean Non-Overlapping Binary Tree Layout + Smooth Node-Identity Animator
  // =========================================================================
  // Symmetric Reingold-Tilford Contour Layout + Smooth Pivot/Transfer Animator
  // =========================================================================

  function computeLayout(tree) {
    if (!tree) {
      return {
        nodes: new Map(),
        edges: [],
        parentOf: new Map(),
        bounds: { x: -360, y: -40, w: 720, h: 360 },
      };
    }

    const MIN_SEP = 74; // minimum horizontal distance between any two nodes at the same depth
    const SINGLE_OFFSET = 42; // clean diagonal offset for single-child nodes
    const Y_STEP = 82;

    // Bottom-up contour measurement: returns { leftC, rightC, lOff, rOff }
    function measure(nd) {
      if (!nd) return null;
      const lm = measure(nd.left);
      const rm = measure(nd.right);

      if (!lm && !rm) {
        nd._lOff = 0;
        nd._rOff = 0;
        return { leftC: [0], rightC: [0] };
      }

      if (lm && !rm) {
        nd._lOff = -SINGLE_OFFSET;
        nd._rOff = 0;
        return {
          leftC: [0, ...lm.leftC.map((v) => v + nd._lOff)],
          rightC: [0, ...lm.rightC.map((v) => v + nd._lOff)],
        };
      }

      if (!lm && rm) {
        nd._lOff = 0;
        nd._rOff = SINGLE_OFFSET;
        return {
          leftC: [0, ...rm.leftC.map((v) => v + nd._rOff)],
          rightC: [0, ...rm.rightC.map((v) => v + nd._rOff)],
        };
      }

      // Both children exist: compute exact minimum separation across all shared levels
      const shared = Math.min(lm.rightC.length, rm.leftC.length);
      let sep = MIN_SEP;
      for (let d = 0; d < shared; d++) {
        const needed = lm.rightC[d] - rm.leftC[d] + MIN_SEP;
        if (needed > sep) sep = needed;
      }

      const lOff = -sep / 2;
      const rOff = sep / 2;
      nd._lOff = lOff;
      nd._rOff = rOff;

      const maxD = Math.max(lm.leftC.length, rm.rightC.length);
      const leftC = [0];
      const rightC = [0];
      for (let d = 0; d < maxD; d++) {
        const lVal =
          d < lm.leftC.length && d < rm.leftC.length
            ? Math.min(lm.leftC[d] + lOff, rm.leftC[d] + rOff)
            : d < lm.leftC.length
            ? lm.leftC[d] + lOff
            : rm.leftC[d] + rOff;
        const rVal =
          d < rm.rightC.length && d < lm.rightC.length
            ? Math.max(rm.rightC[d] + rOff, lm.rightC[d] + lOff)
            : d < rm.rightC.length
            ? rm.rightC[d] + rOff
            : lm.rightC[d] + lOff;
        leftC.push(lVal);
        rightC.push(rVal);
      }

      return { leftC, rightC };
    }

    measure(tree);

    const nodes = new Map();
    const edges = [];
    const parentOf = new Map();

    function assign(nd, x, depth, side, parentId) {
      if (!nd) return;
      const y = depth * Y_STEP;
      nodes.set(nd.id, { id: nd.id, key: nd.key, h: nd.h, bf: nd.bf, x, y, side, parentId });
      if (parentId) {
        parentOf.set(nd.id, parentId);
        edges.push({ key: `${parentId}->${nd.id}`, from: parentId, to: nd.id });
      }
      if (nd.left) assign(nd.left, x + nd._lOff, depth + 1, 'left', nd.id);
      if (nd.right) assign(nd.right, x + nd._rOff, depth + 1, 'right', nd.id);
    }

    // Root anchored at x = 0 so untouched portions of the tree stay steady across frames
    assign(tree, 0, 0, 'root', null);

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    nodes.forEach((n) => {
      if (n.x < minX) minX = n.x;
      if (n.x > maxX) maxX = n.x;
      if (n.y < minY) minY = n.y;
      if (n.y > maxY) maxY = n.y;
    });

    const padX = 86;
    const padY = 60;
    const bounds = {
      x: minX - padX,
      y: minY - padY,
      w: Math.max(460, maxX - minX + padX * 2),
      h: Math.max(280, maxY - minY + padY * 2),
    };

    return { nodes, edges, parentOf, bounds };
  }

  function computeUnifiedBounds(frames) {
    if (!frames || !frames.length) return { x: -360, y: -40, w: 720, h: 360 };
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    let found = false;
    frames.forEach((f) => {
      if (!f?.data?.tree) return;
      const b = computeLayout(f.data.tree).bounds;
      minX = Math.min(minX, b.x);
      maxX = Math.max(maxX, b.x + b.w);
      minY = Math.min(minY, b.y);
      maxY = Math.max(maxY, b.y + b.h);
      found = true;
    });
    if (!found) return { x: -360, y: -40, w: 720, h: 360 };
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
  }

  function styleForHighlight(hl, isImbalanced) {
    if (hl === 'invalid' || isImbalanced) {
      return { fill: 'var(--red-soft)', stroke: 'var(--red)', text: 'var(--red)', sw: 2.2 };
    }
    if (hl === 'amber') {
      return { fill: 'var(--amber-soft)', stroke: 'var(--amber)', text: 'var(--ink)', sw: 2.0 };
    }
    if (hl === 'valid') {
      return { fill: 'var(--green-soft)', stroke: 'var(--green)', text: 'var(--green)', sw: 2.0 };
    }
    if (hl === 'active') {
      return { fill: 'var(--blue-soft)', stroke: 'var(--blue)', text: 'var(--blue)', sw: 2.0 };
    }
    return { fill: 'var(--node-fill)', stroke: 'var(--node-stroke)', text: 'var(--ink)', sw: 1.5 };
  }

  function edgeColor(hl) {
    if (hl === 'invalid') return { stroke: 'var(--red)', sw: 2.2, opacity: 0.92 };
    if (hl === 'amber') return { stroke: 'var(--amber)', sw: 2.0, opacity: 0.9 };
    if (hl === 'valid') return { stroke: 'var(--green)', sw: 2.0, opacity: 0.9 };
    if (hl === 'active') return { stroke: 'var(--blue)', sw: 2.0, opacity: 0.9 };
    return { stroke: 'var(--edge-stroke)', sw: 1.4, opacity: 0.85 };
  }

  function pairKey(a, b) {
    return a < b ? `${a}--${b}` : `${b}--${a}`;
  }

  function renderInterpolated(worldG, frameA, frameB, t, options = {}) {
    Core.clearSvg(worldG);
    const showBadges = options.showBadges !== false;
    const dataA = frameA?.data;
    const dataB = frameB?.data || dataA;
    if (!dataA && !dataB) return { x: -360, y: -40, w: 720, h: 360 };

    const layA = computeLayout(dataA?.tree);
    const layB = computeLayout(dataB?.tree);
    const activeData = t >= 0.5 ? dataB : dataA;
    const highlights = activeData.highlights || {};
    const roles = activeData.roles || {};
    const edgeHi = activeData.edgeHighlights || {};
    const imbSet = new Set(activeData.imbalancedIds || []);

    const allIds = new Set([...layA.nodes.keys(), ...layB.nodes.keys()]);
    if (allIds.size === 0) {
      const txt = Core.svgEl('text', { x: 0, y: 120, class: 'svg-meta', 'font-size': 12.5 }, worldG);
      txt.textContent = 'Empty tree';
      return { x: -360, y: -40, w: 720, h: 360 };
    }

    // 1. Interpolated node positions
    const livePos = new Map();
    allIds.forEach((id) => {
      const a = layA.nodes.get(id);
      const b = layB.nodes.get(id);
      if (a && b) {
        livePos.set(id, {
          x: Core.lerp(a.x, b.x, t),
          y: Core.lerp(a.y, b.y, t),
          opacity: 1,
          scale: 1,
          node: t >= 0.5 ? b : a,
        });
      } else if (b && !a) {
        // Grow newly inserted node smoothly out of its parent
        const pA = b.parentId ? layA.nodes.get(b.parentId) || layB.nodes.get(b.parentId) : null;
        const startX = pA ? pA.x : b.x;
        const startY = pA ? pA.y : b.y - 24;
        livePos.set(id, {
          x: Core.lerp(startX, b.x, t),
          y: Core.lerp(startY, b.y, t),
          opacity: t,
          scale: Core.lerp(0.65, 1, t),
          node: b,
        });
      } else if (a && !b) {
        livePos.set(id, {
          x: a.x,
          y: Core.lerp(a.y, a.y + 12, t),
          opacity: 1 - t,
          scale: Core.lerp(1, 0.55, t),
          node: a,
        });
      }
    });

    const edgeG = Core.svgEl('g', {}, worldG);
    const nodeG = Core.svgEl('g', {}, worldG);
    const R = 20;

    function drawTrimmedLine(x1, y1, r1, x2, y2, r2, st, op) {
      if (op <= 0.02) return;
      const dx = x2 - x1;
      const dy = y2 - y1;
      const dist = Math.hypot(dx, dy);
      if (dist <= r1 + r2 + 1) return;
      const ux = dx / dist;
      const uy = dy / dist;
      Core.svgEl(
        'line',
        {
          x1: (x1 + ux * r1).toFixed(2),
          y1: (y1 + uy * r1).toFixed(2),
          x2: (x2 - ux * r2).toFixed(2),
          y2: (y2 - uy * r2).toFixed(2),
          stroke: st.stroke,
          'stroke-width': st.sw,
          'stroke-opacity': (op * st.opacity).toFixed(3),
          'stroke-linecap': 'round',
        },
        edgeG
      );
    }

    // 2. Clean Pivot-Bar & Sliding-Connector Edge Interpolation
    // Undirected pairs present in both frames stay 100% solid (even when rotating z->y into y->z!)
    const pairsA = new Map();
    layA.edges.forEach((e) => pairsA.set(pairKey(e.from, e.to), e));
    const pairsB = new Map();
    layB.edges.forEach((e) => pairsB.set(pairKey(e.from, e.to), e));

    const drawnPairs = new Set();

    // (a) Persistent & pivoting edges (solid rigid links!)
    pairsB.forEach((eB, pk) => {
      if (!pairsA.has(pk)) return;
      drawnPairs.add(pk);
      const p1 = livePos.get(eB.from);
      const p2 = livePos.get(eB.to);
      if (!p1 || !p2) return;
      const hl = edgeHi[eB.key] || edgeHi[`${eB.to}->${eB.from}`];
      drawTrimmedLine(p1.x, p1.y, R * p1.scale, p2.x, p2.y, R * p2.scale, edgeColor(hl), Math.min(p1.opacity, p2.opacity));
    });

    // (b) Rewired parent edges (subtree transfers like T2/T3 or subtree root reattaching):
    // Slide top endpoint smoothly from old parent to new parent!
    const handledNodes = new Set();
    allIds.forEach((id) => {
      const pAId = layA.parentOf.get(id);
      const pBId = layB.parentOf.get(id);
      if (!pAId || !pBId || pAId === pBId) return;
      const pkA = pairKey(pAId, id);
      const pkB = pairKey(pBId, id);
      if (drawnPairs.has(pkA) || drawnPairs.has(pkB)) return;

      const posChild = livePos.get(id);
      const posOldP = livePos.get(pAId);
      const posNewP = livePos.get(pBId);
      if (!posChild || !posOldP || !posNewP) return;

      handledNodes.add(id);
      drawnPairs.add(pkA);
      drawnPairs.add(pkB);

      const topX = Core.lerp(posOldP.x, posNewP.x, t);
      const topY = Core.lerp(posOldP.y, posNewP.y, t);
      const hl = t >= 0.5 ? edgeHi[`${pBId}->${id}`] : edgeHi[`${pAId}->${id}`];
      drawTrimmedLine(topX, topY, R, posChild.x, posChild.y, R * posChild.scale, edgeColor(hl), posChild.opacity);
    });

    // (c) Remaining appearing edges (e.g. newly inserted leaf edge or newly attached child)
    pairsB.forEach((eB, pk) => {
      if (drawnPairs.has(pk)) return;
      const p1 = livePos.get(eB.from);
      const p2 = livePos.get(eB.to);
      if (!p1 || !p2) return;
      drawTrimmedLine(p1.x, p1.y, R * p1.scale, p2.x, p2.y, R * p2.scale, edgeColor(edgeHi[eB.key]), t * Math.min(p1.opacity, p2.opacity));
    });

    // (d) Remaining disappearing edges (e.g. deleted leaf edge or detached root edge)
    pairsA.forEach((eA, pk) => {
      if (drawnPairs.has(pk)) return;
      const p1 = livePos.get(eA.from);
      const p2 = livePos.get(eA.to);
      if (!p1 || !p2) return;
      drawTrimmedLine(p1.x, p1.y, R * p1.scale, p2.x, p2.y, R * p2.scale, edgeColor(edgeHi[eA.key]), (1 - t) * Math.min(p1.opacity, p2.opacity));
    });

    // 3. Draw Nodes
    livePos.forEach((pos, id) => {
      if (pos.opacity <= 0.02) return;
      const nd = pos.node;
      const isImb = imbSet.has(id);
      const st = styleForHighlight(highlights[id], isImb);

      const g = Core.svgEl(
        'g',
        {
          transform: `translate(${pos.x.toFixed(2)}, ${pos.y.toFixed(2)}) scale(${pos.scale.toFixed(3)})`,
          opacity: pos.opacity.toFixed(3),
        },
        nodeG
      );

      Core.svgEl(
        'circle',
        {
          r: R,
          fill: st.fill,
          stroke: st.stroke,
          'stroke-width': st.sw,
        },
        g
      );

      const keyTxt = Core.svgEl('text', { y: 0.5, class: 'svg-key', fill: st.text }, g);
      keyTxt.textContent = String(nd.key);

      if (showBadges) {
        const bfStr = nd.bf > 0 ? `+${nd.bf}` : String(nd.bf);
        const onLeft = nd.side === 'left';
        const bfTxt = Core.svgEl(
          'text',
          {
            x: onLeft ? -R - 5 : R + 5,
            y: -R + 5,
            class: 'svg-meta',
            'text-anchor': onLeft ? 'end' : 'start',
            'font-size': 10.5,
            'font-weight': isImb ? 700 : 500,
            fill: isImb ? 'var(--red)' : 'var(--ink-muted)',
          },
          g
        );
        bfTxt.textContent = bfStr;
      }

      if (roles[id]) {
        const roleColor =
          highlights[id] === 'invalid'
            ? 'var(--red)'
            : highlights[id] === 'valid'
            ? 'var(--green)'
            : 'var(--amber)';
        if (nd.side === 'root') {
          const rTxt = Core.svgEl('text', { y: -R - 11, class: 'svg-role', fill: roleColor }, g);
          rTxt.textContent = roles[id];
        } else {
          const onLeft = nd.side === 'left';
          const rTxt = Core.svgEl(
            'text',
            {
              x: onLeft ? -R - 6 : R + 6,
              y: 3.5,
              class: 'svg-role',
              'text-anchor': onLeft ? 'end' : 'start',
              fill: roleColor,
            },
            g
          );
          rTxt.textContent = roles[id];
        }
      }
    });

    return layB.bounds;
  }

  NS.AVL = {
    PRESETS,
    buildFromSpec,
    cloneTree,
    recomputeHeights,
    treeToInorderKeys,
    isValidAVL,
    recordInsert,
    recordDelete,
    recordSearch,
    snapshot,
    computeLayout,
    computeUnifiedBounds,
    renderInterpolated,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = NS.AVL;
  }
})(typeof window !== 'undefined' ? window : globalThis);
