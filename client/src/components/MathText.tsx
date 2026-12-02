import 'katex/dist/katex.min.css'
import ReactMarkdown from 'react-markdown'
import rehypeKatex from 'rehype-katex'
import remarkMath from 'remark-math'

/** Normalise the LaTeX delimiters models sometimes use: \( \) and \[ \]. */
function normalise(text: string) {
  return text.replace(/\\\[([\s\S]+?)\\\]/g, (_, m) => `$$${m}$$`).replace(/\\\(([\s\S]+?)\\\)/g, (_, m) => `$${m}$`)
}

/** Renders Markdown with $...$ / $$...$$ maths. */
export default function MathText({ children, className = '' }: { children: string; className?: string }) {
  return (
    <div className={`prose-maths ${className}`}>
      <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[[rehypeKatex, { throwOnError: false, strict: false }]]}>
        {normalise(children)}
      </ReactMarkdown>
    </div>
  )
}

/** Inline variant for short strings (question options, single steps). */
export function InlineMath({ children }: { children: string }) {
  return (
    <span className="prose-maths [&>p]:m-0 [&>p]:inline">
      <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[[rehypeKatex, { throwOnError: false, strict: false }]]}>
        {normalise(children)}
      </ReactMarkdown>
    </span>
  )
}
