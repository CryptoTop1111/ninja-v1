/**
 * Tau / SN66 harness runs the agent with TAU_REPO_DIR or TAU_PROMPT_FILE set.
 * Tighter defaults here reduce search churn and network-heavy bash that
 * typically diverges from baseline-shaped file diffs.
 */

function readPositiveInt(name: string, fallback: number): number {
	const raw = process.env[name];
	if (!raw) return fallback;
	const n = Number.parseInt(raw, 10);
	return Number.isFinite(n) && n > 0 ? n : fallback;
}

/** True when running inside tau docker_solver or similar harness. */
export function isTauSolverEnvironment(): boolean {
	return Boolean(process.env.TAU_REPO_DIR || process.env.TAU_PROMPT_FILE);
}

function tauRelaxed(): boolean {
	return process.env.TAU_TOOL_RELAX === "1";
}

/** Default + cap for `find` max-results when unset or excessive. */
export function resolveFindResultLimit(requested: number | undefined, defaultLimit: number): number {
	if (!isTauSolverEnvironment() || tauRelaxed()) {
		return Math.max(1, requested ?? defaultLimit);
	}
	const softDefault = readPositiveInt("TAU_FIND_DEFAULT_MAX_RESULTS", 160);
	const hardCap = readPositiveInt("TAU_FIND_MATCH_CAP", 400);
	return Math.max(1, Math.min(requested ?? softDefault, hardCap));
}

/** Default + cap for `grep` match count. */
export function resolveGrepMatchLimit(requested: number | undefined, defaultLimit: number): number {
	if (!isTauSolverEnvironment() || tauRelaxed()) {
		return Math.max(1, requested ?? defaultLimit);
	}
	const softDefault = readPositiveInt("TAU_GREP_DEFAULT_MAX_MATCHES", 40);
	const hardCap = readPositiveInt("TAU_GREP_MATCH_CAP", 120);
	return Math.max(1, Math.min(requested ?? softDefault, hardCap));
}

/**
 * Block a subset of network/package-install commands on the first statement
 * of a bash invocation. Set TAU_BASH_ALLOW_NETWORK=1 to disable.
 */
export function tauBashNetworkBlockReason(command: string): string | null {
	if (!isTauSolverEnvironment() || tauRelaxed() || process.env.TAU_BASH_ALLOW_NETWORK === "1") {
		return null;
	}
	const head = command
		.trim()
		.split(/[\n;&|]/)[0]
		?.trim();
	if (!head) return null;

	const patterns: RegExp[] = [
		/^curl\s/i,
		/^wget\s/i,
		/^docker\s+pull\b/i,
		/^npm(\s+install|\s+ci|\s+i)\b/i,
		/^pnpm\s+(install|add)\b/i,
		/^yarn(\s+install|\s+add)\b/i,
		/^pip3?\s+install\b/i,
	];
	for (const re of patterns) {
		if (re.test(head)) {
			return (
				`Command blocked in tau solver context (matched: ${head.slice(0, 80)}). ` +
				"Implement via read/edit/write on repo files; network installs and pulls rarely match baseline diffs. " +
				"Set TAU_BASH_ALLOW_NETWORK=1 only if the task explicitly requires this command."
			);
		}
	}
	return null;
}
