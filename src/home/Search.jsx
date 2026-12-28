import { useEffect, useRef, useState } from 'react'
import { search } from './content.js'

export default function Search({ onCountry }) {
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  const [at, setAt] = useState(0)
  const input = useRef(null)
  const list = search(text)

  useEffect(() => {
    // "/" jumps to the search box from anywhere on the page.
    const key = (e) => { if (e.key === '/' && !e.metaKey && !e.ctrlKey && document.activeElement !== input.current) { e.preventDefault(); input.current.focus() } }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [])

  const choose = (x) => {
    if (!x) return
    setOpen(false); setText('')
    if (x.iso) { onCountry(x.iso); input.current.blur() } else location.href = x.href
  }
  const key = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setOpen(true); setAt((i) => (list.length ? (i + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length : 0)) }
    else if (e.key === 'Enter') { e.preventDefault(); if (open) choose(list[at]) }
    else if (e.key === 'Escape') { setOpen(false); input.current.blur() }
  }
  return (
    <div className="search">
      <input ref={input} type="text" role="combobox" aria-label="Find a country, food or project" aria-expanded={open} aria-controls="results" aria-autocomplete="list" aria-activedescendant={open && list[at] ? `r${at}` : undefined}
        placeholder="Find a country, food or project" autoComplete="off" spellCheck="false" value={text}
        onChange={(e) => { setText(e.target.value); setAt(0); setOpen(true) }} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)} onKeyDown={key} />
      <kbd aria-hidden="true">/</kbd>
      {open && (
        <ul id="results" role="listbox" aria-label="Results">
          {list.map((x, i) => (
            <li key={`${x.kind} ${x.name} ${x.href ?? x.iso}`} id={`r${i}`} role="option" aria-selected={i === at} onPointerDown={(e) => { e.preventDefault(); choose(x) }} onPointerMove={() => setAt(i)}>
              <b>{x.name}</b><span>{x.note}</span><i>{x.kind}</i>
            </li>
          ))}
          {!list.length && <li className="nothing">Nothing matches “{text}”.</li>}
        </ul>
      )}
    </div>
  )
}
