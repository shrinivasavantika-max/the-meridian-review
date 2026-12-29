import { useEffect, useState } from 'react'
import SiteBar from '../shared/SiteBar.jsx'
import HomeGlobe from './HomeGlobe.jsx'
import Search from './Search.jsx'

export default function Home() {
  const [page, setPage] = useState(() => (location.hash === '#about' ? 'about' : 'home'))

  useEffect(() => {
    const sync = () => setPage(location.hash === '#about' ? 'about' : 'home')
    addEventListener('popstate', sync)
    return () => removeEventListener('popstate', sync)
  }, [])
  useEffect(() => { document.title = page === 'about' ? 'About | The Meridian Review' : 'The Meridian Review' }, [page])
  const goTo = (to) => () => { if (to !== page) history.pushState(null, '', to === 'about' ? '#about' : location.pathname); setPage(to) }

  return (
    <div className="hub">
      <SiteBar root="./" current={page} onHome={goTo('home')} onAbout={goTo('about')}><Search /></SiteBar>
      <main>
        <div className="panel">
          {page === 'about' ? (
            <div className="about">
              <h1>About the Review</h1>
              <p>The Meridian Review publishes independent student research into how economies depend on one another.</p>
              <p>Every project shows its data, its method and its limits, so anyone can check the working.</p>
            </div>
          ) : (
            <header>
              <h1>The Meridian Review</h1>
              <p>An independent platform exploring the intersections of economics, geopolitics, and global affairs through the perspectives of Singapore and the UAE, examining their roles, relationships, and influence in an increasingly interconnected world.</p>
            </header>
          )}
        </div>
        <HomeGlobe />
      </main>
    </div>
  )
}
