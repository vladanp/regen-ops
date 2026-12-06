import { Fragment } from "react";

export interface HighlightedTextProps {
  readonly snippet: string;
  readonly className?: string;
}

/**
 * Safely renders OpenSearch `<em>...</em>` highlighted fragments as React nodes
 * without using `dangerouslySetInnerHTML`.
 */
export function HighlightedText({ snippet, className }: HighlightedTextProps) {
  const parts = snippet.split(/(<em>.*?<\/em>)/g);

  return (
    <span className={className}>
      {parts.map((part, idx) => {
        if (part.startsWith("<em>") && part.endsWith("</em>")) {
          const text = part.slice(4, -5);
          return (
            <mark
              key={idx}
              className="rounded-xs bg-highlight-bg px-0.5 font-medium text-highlight-ink"
            >
              {text}
            </mark>
          );
        }
        return <Fragment key={idx}>{part}</Fragment>;
      })}
    </span>
  );
}
