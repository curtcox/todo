// Positions tasks for the dependency graph: a layered drawing, left to right,
// where everything a task waits for is to its left.
const NODE = { width: 180, height: 58 }, GAP = { x: 70, y: 18 }, LIMIT = 400;

// Edges among the tasks to show: dependencies, and tasks that give what another needs.
export function graphEdges(tasks) {
  const ids = new Set(tasks.map(task => task.id)), edges = new Map();
  for (const task of tasks) {
    for (const { id, type } of task.dependsOn) if (ids.has(id) && id !== task.id) edges.set(`${id} ${task.id}`, { from: id, to: task.id, kind: 'task', type });
    for (const name of task.needs) for (const other of tasks) if (other !== task && other.gives.includes(name) && !edges.has(`${other.id} ${task.id}`)) edges.set(`${other.id} ${task.id}`, { from: other.id, to: task.id, kind: 'capability', label: name });
  }
  return [...edges.values()];
}

export function layoutGraph(tasks) {
  const edges = graphEdges(tasks), linked = new Set(edges.flatMap(edge => [edge.from, edge.to]));
  const nodes = tasks.filter(task => linked.has(task.id)).map(task => task.id), alone = tasks.length - nodes.length;
  if (nodes.length > LIMIT) return { tooMany: nodes.length, limit: LIMIT, nodes: [], edges: [], alone };
  // Loops are broken by ignoring the edge that closes them.
  const out = new Map(nodes.map(id => [id, []])), color = new Map(), order = [];
  for (const edge of edges) out.get(edge.from).push(edge);
  for (const root of nodes) {
    if (color.has(root)) continue;
    const work = [[root, 0]]; color.set(root, 1);
    while (work.length) {
      const frame = work.at(-1), edge = out.get(frame[0])[frame[1]++];
      if (!edge) { color.set(frame[0], 2); order.push(frame[0]); work.pop(); }
      else if (color.get(edge.to) === 1) edge.back = true;
      else if (!color.has(edge.to)) { color.set(edge.to, 1); work.push([edge.to, 0]); }
    }
  }
  const rank = new Map(nodes.map(id => [id, 0]));
  for (const id of order.reverse()) for (const edge of out.get(id)) if (!edge.back) rank.set(edge.to, Math.max(rank.get(edge.to), rank.get(id) + 1));
  // Long edges get a stand-in point in each layer they cross, so they route between nodes.
  const layers = [], cells = new Map();
  const cell = (id, layer, real) => { const item = { id, real, left: [], right: [], y: 0 }; (layers[layer] ??= []).push(item); cells.set(id, item); return item; };
  for (const id of nodes) cell(id, rank.get(id), true);
  for (const [index, edge] of edges.entries()) {
    if (edge.back) continue;
    edge.chain = [cells.get(edge.from)];
    for (let layer = rank.get(edge.from) + 1; layer < rank.get(edge.to); layer++) edge.chain.push(cell(`e${index}-${layer}`, layer, false));
    edge.chain.push(cells.get(edge.to));
    edge.chain.slice(1).forEach((item, at) => { item.left.push(edge.chain[at]); edge.chain[at].right.push(item); });
  }
  // Order each layer by the middle of its neighbors, sweeping both ways.
  const number = layer => layer.forEach((item, index) => { item.at = index; });
  layers.forEach(number);
  for (let sweep = 0; sweep < 12; sweep++) {
    const forward = sweep % 2 === 0, list = forward ? layers.slice(1) : layers.slice(0, -1).reverse();
    for (const layer of list) {
      for (const item of layer) { const near = forward ? item.left : item.right; item.key = near.length ? near.reduce((total, other) => total + other.at / Math.max(1, near.length), 0) : item.at; }
      layer.sort((a, b) => a.key - b.key); number(layer);
    }
  }
  const tall = item => item.real ? NODE.height + GAP.y : 24;
  for (const [index, layer] of layers.entries()) {
    let next = 0;
    for (const item of layer) {
      item.x = index * (NODE.width + GAP.x);
      const wish = item.left.length ? item.left.reduce((total, other) => total + other.y, 0) / item.left.length : 0;
      item.y = Math.max(next, wish); next = item.y + tall(item);
    }
  }
  // y is a node's top; a stand-in's y is where the line passes.
  const middle = item => item.y + (item.real ? NODE.height / 2 : 12), real = [...cells.values()].filter(item => item.real);
  return { node: NODE, alone,
    width: layers.length * (NODE.width + GAP.x) - GAP.x, height: Math.max(0, ...[...cells.values()].map(item => item.y + tall(item))),
    nodes: real.map(({ id, x, y }) => ({ id, x, y })),
    edges: edges.map(({ from, to, kind, label, back, chain }) => ({ from, to, kind, label, back: Boolean(back),
      points: back ? [[cells.get(from).x + NODE.width, middle(cells.get(from))], [cells.get(to).x, middle(cells.get(to))]]
        : chain.flatMap((item, at) => at === 0 ? [[item.x + NODE.width, middle(item)]] : item.real ? [[item.x, middle(item)]] : [[item.x, middle(item)], [item.x + NODE.width, middle(item)]]) })) };
}
