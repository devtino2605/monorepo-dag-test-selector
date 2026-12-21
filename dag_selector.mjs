/**
 * Topological Reverse-Reachability Blast-Radius Test Selector for Polyglot Monorepos.
 * Computes the transitive closure of affected workspace packages from changed file paths,
 * escalating safely to full-suite execution when root lockfiles or CI configs change.
 */

const GLOBAL_ESCALATION_PATTERNS = [
  /^package-lock\.json$/,
  /^pnpm-lock\.yaml$/,
  /^Cargo\.lock$/,
  /^\.github\/workflows\//,
  /^tsconfig\.base\.json$/,
];

export function selectAffectedWorkspaces(packages, changedFiles) {
  const globalTrigger = changedFiles.find((file) =>
    GLOBAL_ESCALATION_PATTERNS.some((rx) => rx.test(file.replace(/\\/g, '/')))
  );
  if (globalTrigger) {
    return {
      fullSuite: true,
      reason: `Global dependency/CI config modified (${globalTrigger})`,
      affected: packages.map((p) => p.name).sort(),
    };
  }

  // Build reverse dependency adjacency list: depName -> Set<dependentName>
  const reverseDeps = new Map();
  const sortedByPathLen = [...packages].sort((a, b) => b.path.length - a.path.length);

  for (const pkg of packages) {
    if (!reverseDeps.has(pkg.name)) reverseDeps.set(pkg.name, new Set());
    for (const dep of pkg.dependencies || []) {
      if (!reverseDeps.has(dep)) reverseDeps.set(dep, new Set());
      reverseDeps.get(dep).add(pkg.name);
    }
  }

  // Seed directly modified packages via longest-prefix directory match
  const visited = new Set();
  const queue = [];

  for (const rawFile of changedFiles) {
    const norm = rawFile.replace(/\\/g, '/').replace(/^\/+/, '');
    const owner = sortedByPathLen.find(
      (pkg) => norm === pkg.path || norm.startsWith(pkg.path.replace(/\/+$/, '') + '/')
    );
    if (owner && !visited.has(owner.name)) {
      visited.add(owner.name);
      queue.push(owner.name);
    }
  }

  // BFS reverse-reachability traversal
  while (queue.length > 0) {
    const current = queue.shift();
    for (const dependent of reverseDeps.get(current) || []) {
      if (!visited.has(dependent)) {
        visited.add(dependent);
        queue.push(dependent);
      }
    }
  }

  return {
    fullSuite: false,
    reason: `Transitive blast-radius closure (${visited.size}/${packages.length} packages)`,
    affected: [...visited].sort(),
  };
}
