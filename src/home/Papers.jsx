import HomeGlobe from './HomeGlobe.jsx'
import { linkTo } from './content.js'
import { papers } from '../shared/papers.js'
import { projects } from '../shared/projects.js'

function Paper({ paper }) {
  const project = projects.find((p) => p.id === paper.project)
  return (
    <li>
      <h2><a href={`./papers/${paper.file}`}>{paper.title}</a></h2>
      <p className="by">{paper.authors}, {paper.date}</p>
      {paper.summary && <p>{paper.summary}</p>}
      <p className="go"><a href={`./papers/${paper.file}`}>Read the paper (PDF)</a>{project && <a href={linkTo(project)}>See the project: {project.name}</a>}</p>
    </li>
  )
}

export default function Papers() {
  return (
    <main className="about papers">
      <HomeGlobe quiet />
      <article>
        <h1>Research Paper Repository</h1>
        <p className="intro">The research papers behind our projects, all in one place.</p>
        {papers.length ? <ul>{papers.map((p) => <Paper key={p.file} paper={p} />)}</ul> : <p className="none">No papers have been added yet. Each one will appear here when it is published.</p>}
      </article>
    </main>
  )
}
