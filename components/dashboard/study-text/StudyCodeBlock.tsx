"use client";

import { useState, type ReactNode } from "react";
import { Check, Copy } from "lucide-react";
import { codeLanguageLabel } from "@/lib/safe-markup";

const KEYWORDS = new Set([
  "const", "let", "var", "function", "return", "if", "else", "for", "while", "switch", "case", "break",
  "continue", "try", "catch", "finally", "throw", "new", "class", "extends", "import", "from", "export",
  "default", "async", "await", "type", "interface", "enum", "def", "elif", "lambda", "with", "as",
  "pass", "yield", "True", "False", "None", "true", "false", "null", "undefined", "select", "where",
  "insert", "update", "delete", "create", "table", "into", "values", "join", "on", "group", "order", "by",
  "limit", "and", "or", "not", "in", "is", "public", "private", "static", "void", "int", "float", "string",
  "boolean", "struct", "fn", "mut", "pub", "impl"
]);

const TOKEN_REGEX =
  /(\/\/[^\n]*|#[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;

/** Pure React syntax highlighter — zero dangerouslySetInnerHTML, zero XSS risk. */
function highlightCode(code: string, language: string): ReactNode[] {
  const lang = language.toLowerCase();
  const isPlain = !lang || lang === "text" || lang === "txt" || lang === "plain";
  if (isPlain || code.length > 16000) return [code];

  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  TOKEN_REGEX.lastIndex = 0;
  while ((match = TOKEN_REGEX.exec(code)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(code.slice(lastIndex, match.index));
    }
    const token = match[0];
    let className: string | undefined;

    if (
      token.startsWith("//") ||
      token.startsWith("/*") ||
      (token.startsWith("#") && (lang.includes("py") || lang.includes("sh") || lang.includes("bash") || lang.includes("yaml") || lang.includes("sql")))
    ) {
      className = "text-[color:var(--text-3)] italic";
    } else if (token.startsWith('"') || token.startsWith("'") || token.startsWith("`")) {
      className = "text-emerald-400";
    } else if (/^\d/.test(token)) {
      className = "text-amber-300";
    } else if (KEYWORDS.has(token) || KEYWORDS.has(token.toLowerCase())) {
      className = "text-sky-400 font-medium";
    } else if (/^[A-Z][A-Za-z0-9_]+$/.test(token)) {
      className = "text-violet-300";
    }

    if (className) {
      nodes.push(
        <span key={key++} className={className}>
          {token}
        </span>
      );
    } else {
      nodes.push(token);
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < code.length) {
    nodes.push(code.slice(lastIndex));
  }
  return nodes;
}

export function StudyCodeBlock({
  code,
  language,
  className
}: {
  code: string;
  language?: string;
  className?: string;
}) {
  const resolvedLanguage =
    language || (className?.match(/language-([a-z0-9_+-]+)/i)?.[1] ?? "text");
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in insecure contexts.
    }
  };

  return (
    <div className="study-code-block">
      <div className="study-code-head">
        <span className="study-code-lang">{codeLanguageLabel(resolvedLanguage)}</span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="study-code-copy"
          aria-label={copied ? "Copied code" : "Copy code"}
        >
          {copied ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
          <span>{copied ? "Copied" : "Copy"}</span>
        </button>
      </div>
      <pre className="study-code-pre">
        <code className={resolvedLanguage ? `language-${resolvedLanguage}` : undefined}>
          {highlightCode(code, resolvedLanguage)}
        </code>
      </pre>
    </div>
  );
}
