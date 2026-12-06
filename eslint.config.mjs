import fs from "node:fs";
import path from "node:path";
import js from "@eslint/js";
import tseslint from "typescript-eslint";

const manifestPath = path.resolve(import.meta.dirname, "regen.manifest.json");
const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));

const RAW_FORBIDDEN_ELEMENTS = new Set(["button", "input", "select", "textarea"]);
const ROGUE_COLOR_REGEX =
  /(#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(|\b(?:bg|text|border|ring|fill|stroke)-(?:red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|zinc|neutral|stone)-\d{2,3}\b|\b(?:bg|text|border)-\[[^\]]+\])/;

const regenConservationPlugin = {
  rules: {
    "no-raw-form-controls": {
      meta: {
        type: "problem",
        docs: {
          description:
            "Disposable feature grains must compose UI controls from @regen-ops/design-system instead of raw HTML form elements."
        },
        schema: []
      },
      create(context) {
        return {
          JSXOpeningElement(node) {
            if (node.name && node.name.type === "JSXIdentifier" && RAW_FORBIDDEN_ELEMENTS.has(node.name.name)) {
              context.report({
                node,
                message: `Raw <${node.name.name}> is forbidden in disposable feature grains. Compose from @regen-ops/design-system instead.`
              });
            }
          }
        };
      }
    },
    "no-inline-styles": {
      meta: {
        type: "problem",
        docs: {
          description: "Disallow inline style props in disposable feature grains to preserve UI conservation."
        },
        schema: []
      },
      create(context) {
        return {
          JSXAttribute(node) {
            if (node.name && node.name.type === "JSXIdentifier" && node.name.name === "style") {
              context.report({
                node,
                message: "Inline style props are forbidden in disposable feature grains. Use @regen-ops/design-system components or semantic token classes."
              });
            }
          }
        };
      }
    },
    "no-rogue-colors": {
      meta: {
        type: "problem",
        docs: {
          description: "Disallow hardcoded colors or raw Tailwind palette utilities in disposable feature grains."
        },
        schema: []
      },
      create(context) {
        function checkLiteral(node, text) {
          const match = ROGUE_COLOR_REGEX.exec(text);
          if (match) {
            context.report({
              node,
              message: `Hardcoded or non-semantic color "${match[0]}" is forbidden in disposable feature grains. Use @regen-ops/design-system semantic tokens instead.`
            });
          }
        }
        return {
          Literal(node) {
            if (typeof node.value === "string") {
              checkLiteral(node, node.value);
            }
          },
          TemplateElement(node) {
            if (node.value && typeof node.value.raw === "string") {
              checkLiteral(node, node.value.raw);
            }
          }
        };
      }
    },
    "allowed-imports-only": {
      meta: {
        type: "problem",
        docs: {
          description: "Enforce regen.manifest.json allowedImports boundaries for disposable feature grains."
        },
        schema: []
      },
      create(context) {
        const filename = context.filename.replaceAll("\\", "/");
        const matchedEntry = Object.entries(manifest.disposable).find(([, cfg]) =>
          filename.includes(`/${cfg.packageDir}/`)
        );
        if (!matchedEntry) return {};
        const [grainName, grainConfig] = matchedEntry;
        const allowed = new Set(grainConfig.allowedImports);

        function checkSource(node, source) {
          if (source.startsWith(".") || source.startsWith("/")) return;
          const pkgRoot = source.startsWith("@")
            ? source.split("/").slice(0, 2).join("/")
            : source.split("/")[0];
          if (!allowed.has(source) && !allowed.has(pkgRoot)) {
            context.report({
              node,
              message: `Boundary violation in disposable grain "${grainName}": import "${source}" is not in regen.manifest.json allowedImports (${[...allowed].join(", ")}).`
            });
          }
          if (source.startsWith("@regen-ops/") && source !== pkgRoot) {
            context.report({
              node,
              message: `Deep subpath import "${source}" crosses package boundary; import from "${pkgRoot}" root entrypoint only.`
            });
          }
        }

        return {
          ImportDeclaration(node) {
            if (node.source && typeof node.source.value === "string") {
              checkSource(node.source, node.source.value);
            }
          },
          ExportNamedDeclaration(node) {
            if (node.source && typeof node.source.value === "string") {
              checkSource(node.source, node.source.value);
            }
          },
          ExportAllDeclaration(node) {
            if (node.source && typeof node.source.value === "string") {
              checkSource(node.source, node.source.value);
            }
          }
        };
      }
    }
  }
};

export default [
  {
    ignores: [
      "**/node_modules/**",
      "**/dist/**",
      "**/build/**",
      "**/.react-router/**",
      "**/.turbo/**",
      ".regen/**"
    ]
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }
      ]
    }
  },
  {
    files: ["packages/features/**/*.{ts,tsx}"],
    plugins: {
      "regen-conservation": regenConservationPlugin
    },
    rules: {
      "regen-conservation/no-raw-form-controls": "error",
      "regen-conservation/no-inline-styles": "error",
      "regen-conservation/no-rogue-colors": "error",
      "regen-conservation/allowed-imports-only": "error"
    }
  }
];
