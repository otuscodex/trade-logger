import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

// Muestra un documento Markdown del repo (incluido al compilar) con el estilo de la app.
// No interpreta HTML incrustado. Los enlaces web se abren en el navegador; los enlaces a otros
// documentos se pasan a onDocLink para que la app los muestre.
export default function Markdown({ source, onDocLink }: { source: string; onDocLink?: (file: string) => void }) {
  return (
    <div className="markdown">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ href = '', children }) => (
            <a
              href={href}
              onClick={(e) => {
                e.preventDefault()
                if (/^https:\/\//i.test(href)) window.trades.openExternal(href)
                else if (onDocLink && /\.md$/i.test(href)) onDocLink(href.split('/').pop() ?? href)
              }}
            >
              {children}
            </a>
          ),
          table: ({ children }) => (
            <div className="markdown-table">
              <table className="table">{children}</table>
            </div>
          )
        }}
      >
        {source}
      </ReactMarkdown>
    </div>
  )
}
