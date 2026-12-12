/**
 * Deterministic IPv4 CIDR subnetting utilities and Bellman-Ford / Dijkstra shortest path tracing.
 */

export function intToIp(num) {
  const u = num >>> 0;
  return [(u >>> 24) & 255, (u >>> 16) & 255, (u >>> 8) & 255, u & 255].join(".");
}

export function ipToBinary(ipStr) {
  return ipStr
    .split(".")
    .map((o) => Number(o).toString(2).padStart(8, "0"))
    .join(".");
}

export function parseIpv4Subnet(cidrInput) {
  const match = String(cidrInput ?? "")
    .trim()
    .match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?:\/(\d{1,2}))?$/);
  if (!match) {
    throw new Error("Enter valid IPv4/CIDR syntax (for example 192.168.10.75/26).");
  }
  const octets = [Number(match[1]), Number(match[2]), Number(match[3]), Number(match[4])];
  if (octets.some((o) => o < 0 || o > 255)) {
    throw new Error("Each IPv4 octet must be between 0 and 255.");
  }
  const prefix = match[5] !== undefined ? Number(match[5]) : 24;
  if (prefix < 0 || prefix > 32) {
    throw new Error("CIDR prefix length must be between /0 and /32.");
  }

  const ipInt = (((octets[0] << 24) | (octets[1] << 16) | (octets[2] << 8) | octets[3]) >>> 0);
  const maskInt = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  const wildcardInt = (~maskInt) >>> 0;
  const netInt = (ipInt & maskInt) >>> 0;
  const broadcastInt = (netInt | wildcardInt) >>> 0;
  const totalAddresses = 2 ** (32 - prefix);
  const usableHosts = prefix === 32 ? 1 : prefix === 31 ? 2 : Math.max(0, totalAddresses - 2);
  const firstHostInt = prefix >= 31 ? netInt : (netInt + 1) >>> 0;
  const lastHostInt = prefix >= 31 ? broadcastInt : (broadcastInt - 1) >>> 0;

  return {
    ip: octets.join("."),
    prefix,
    mask: intToIp(maskInt),
    wildcard: intToIp(wildcardInt),
    networkId: intToIp(netInt),
    broadcastIp: intToIp(broadcastInt),
    firstHost: intToIp(firstHostInt),
    lastHost: intToIp(lastHostInt),
    totalAddresses,
    usableHosts,
    binaryIp: ipToBinary(octets.join(".")),
    binaryMask: ipToBinary(intToIp(maskInt)),
    netInt,
  };
}

export function splitCidrSubnets(cidrInput, extraBits = 1) {
  const parent = parseIpv4Subnet(cidrInput);
  const add = Math.max(1, Math.min(4, Math.floor(Number(extraBits) || 1)));
  const newPrefix = parent.prefix + add;
  if (newPrefix > 32) {
    throw new Error(`Cannot borrow ${add} host bits from /${parent.prefix}.`);
  }
  const count = 1 << add;
  const step = 2 ** (32 - newPrefix);
  const out = [];
  for (let i = 0; i < count; i += 1) {
    const startIp = intToIp((parent.netInt + i * step) >>> 0);
    out.push(parseIpv4Subnet(`${startIp}/${newPrefix}`));
  }
  return out;
}

/**
 * Computes Bellman-Ford distance relaxation passes cleanly for interactive distance-vector routing visualization.
 */
export function traceBellmanFord(nodes = [], edges = [], source = nodes[0]) {
  const dist = Object.fromEntries(nodes.map((n) => [n, n === source ? 0 : Infinity]));
  const nextHop = Object.fromEntries(nodes.map((n) => [n, n === source ? n : null]));
  const rounds = [{ round: 0, dist: { ...dist }, nextHop: { ...nextHop }, note: `Initialized distances from ${source}.` }];

  for (let r = 1; r < nodes.length; r += 1) {
    let changed = false;
    for (const { u, v, w } of edges) {
      if (dist[u] !== Infinity && dist[u] + w < dist[v]) {
        dist[v] = dist[u] + w;
        nextHop[v] = u === source ? v : nextHop[u];
        changed = true;
      }
      if (dist[v] !== Infinity && dist[v] + w < dist[u]) {
        dist[u] = dist[v] + w;
        nextHop[u] = v === source ? u : nextHop[v];
        changed = true;
      }
    }
    rounds.push({
      round: r,
      dist: { ...dist },
      nextHop: { ...nextHop },
      note: changed ? `Relaxation pass ${r}: updated reachable shorter distances.` : `Converged cleanly at pass ${r}.`,
    });
    if (!changed) break;
  }
  return rounds;
}
