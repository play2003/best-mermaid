import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import createDOMPurify from "dompurify";

/**
 * 回归：dompurify 安全版本下限。
 *
 * 3.4.17 及以下存在 SAFE_FOR_TEMPLATES 绕过（GHSA-qm7q-q8h9-jg8q、
 * GHSA-hrxw-jjj6-2g2j），而 dompurify 是 mermaid 的运行时依赖、会打进
 * main.js 随插件分发。插件虽用 securityLevel: "strict" 兜底，但库本身的
 * 已知绕过属于第一层失效，必须靠 overrides 抬到修复版本。
 *
 * 另外钉死行为契约：升级不得放行 <script> / 内联事件，也不得误杀合法 SVG。
 * 若哪天 mermaid 升级后 dompurify 被降回旧版，这条会失败。
 */

const FIXED_VERSION = "3.5.1";

describe("dompurify 安全版本与清洗行为", () => {
	it(`安装的 dompurify >= ${FIXED_VERSION}（SAFE_FOR_TEMPLATES 绕过已修复）`, () => {
		const pkgPath = join(process.cwd(), "node_modules", "dompurify", "package.json");
		const version = JSON.parse(readFileSync(pkgPath, "utf8")).version as string;
		const [maj, min, patch] = version.split(".").map(Number);
		const [fMaj, fMin, fPatch] = FIXED_VERSION.split(".").map(Number);
		const atLeast =
			maj > fMaj ||
			(maj === fMaj && min > fMin) ||
			(maj === fMaj && min === fMin && patch >= fPatch);
		expect(atLeast, `实际安装 ${version}，低于 ${FIXED_VERSION}`).toBe(true);
	});

	it("保留合法 SVG 结构", () => {
		const DP = createDOMPurify(window);
		const out = DP.sanitize(
			'<svg><g class="node"><rect width="10" height="10"/><text>A</text></g></svg>',
			{ USE_PROFILES: { svg: true } },
		);
		expect(out).toContain("<rect");
		expect(out).toContain("<text");
	});

	it("剥离 <script> 与内联事件", () => {
		const DP = createDOMPurify(window);
		const out = DP.sanitize(
			'<svg onload="alert(1)"><script>alert(2)</script><rect/></svg>',
			{ USE_PROFILES: { svg: true } },
		);
		expect(out).not.toContain("script");
		expect(out).not.toContain("onload");
	});
});
