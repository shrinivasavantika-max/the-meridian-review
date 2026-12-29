import './sitebar.css'
import { projects } from './projects.js'

/** The tabs across the top of every page. `root` is the path back to the home page, and `children` sit at the right. */
export default function SiteBar({ root, current, onHome, onPapers, onAbout, children }) {
  const inPage = (fn) => fn && ((e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); fn() })
  const tab = (id, name, href, onClick) => <a key={id} href={href} onClick={onClick} aria-current={current === id ? 'page' : undefined}>{name}</a>
  return (
    <nav className="sitebar" aria-label="The Meridian Review">
      <a className="sitebar-name" href={root} onClick={inPage(onHome)}>The Meridian Review</a>
      <div className="sitebar-tabs">
        {tab('home', 'Home', root, inPage(onHome))}
        {projects.map((p) => tab(p.id, p.name, root + p.path))}
        {tab('papers', 'Research Paper Repository', `${root}#papers`, inPage(onPapers))}
        {tab('about', 'About', `${root}#about`, inPage(onAbout))}
      </div>
      {children}
    </nav>
  )
}
