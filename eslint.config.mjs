// Same rule set as Obsidian's community plugin review (eslint-plugin-obsidianmd).
// Run from the project root (`npm run lint`) so manifest.json / package.json / LICENSE are checked too.
import { defineConfig, globalIgnores } from "eslint/config";
import obsidianmd from "eslint-plugin-obsidianmd";
import tseslint from "typescript-eslint";

export default defineConfig([
	// Build output, Node build scripts and the manual-test vault are not plugin code.
	globalIgnores([
		"node_modules",
		"dist",
		"main.js",
		"styles.css",
		"esbuild.config.mjs",
		"scripts",
		".test-build",
		"test-vault",
	]),
	...obsidianmd.configs.recommended,
	// Checked by the community plugin scorecard as well.
	{
		files: ["**/*.ts"],
		plugins: { "@typescript-eslint": tseslint.plugin },
		rules: {
			"@typescript-eslint/no-require-imports": "error",
			"obsidianmd/prefer-create-el": "error",
		},
	},
	{
		languageOptions: {
			parserOptions: {
				projectService: {
					allowDefaultProject: ["eslint.config.*"],
				},
			},
		},
	},
]);
