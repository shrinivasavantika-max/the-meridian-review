import { useEffect, useState } from 'react'
import SiteBar from '../shared/SiteBar.jsx'
import About from './About.jsx'
import HomeGlobe from './HomeGlobe.jsx'
import Papers from './Papers.jsx'
import Search from './Search.jsx'

// The pages that share this address, each at its own #name.
const TITLES = { about: 'About', papers: 'Research Paper Repository' }
const fromHash = () => (location.hash.slice(1) in TITLES ? location.hash.slice(1) : 'home')

export default function Home() {
  const [page, setPage] = useState(fromHash)

  useEffect(() => {
    const sync = () => setPage(fromHash())
    addEventListener('popstate', sync)
    return () => removeEventListener('popstate', sync)
  }, [])
  useEffect(() => { document.title = page === 'home' ? 'The Meridian Review' : `${TITLES[page]} | The Meridian Review` }, [page])
  const goTo = (to) => () => { if (to !== page) history.pushState(null, '', to === 'home' ? location.pathname : `#${to}`); setPage(to); scrollTo(0, 0) }

  return (
    <div className={page === 'home' ? 'hub' : 'hub reading'}>
      <SiteBar root="./" current={page} onHome={goTo('home')} onPapers={goTo('papers')} onAbout={goTo('about')}><Search /></SiteBar>
      {page === 'about' ? <About /> : page === 'papers' ? <Papers /> : (
        <main>
          <div className="panel">
            <header>
              <h1>The Meridian Review</h1>
              <p>An independent platform exploring the intersections of economics, geopolitics, and global affairs through the perspectives of Singapore and the UAE, examining their roles, relationships, and influence in an increasingly interconnected world.</p>
            </header>
          </div>
          <HomeGlobe />
        </main>
      )}
    </div>
  )
}
