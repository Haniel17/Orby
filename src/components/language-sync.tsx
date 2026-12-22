'use client'

import { useEffect } from 'react'
import type { Language } from '@/lib/languages'
import { useOrby } from '@/lib/store'

// Shows Orby's main words in the language chosen in Settings (saved with the account). The screens are written in
// English; a piece of text that is exactly one of the known words is swapped where it stands, before it is painted.
// Everything else (sentences, and what the person typed) stays as it is.
export function LanguageSync() {
  const language = useOrby().state.language
  useEffect(() => {
    if (!language) return
    let stop: (() => void) | undefined
    let live = true
    void import('@/lib/translations')
      .then(({ words }) => {
        if (live) stop = translatePage(words(language), language)
      })
      .catch(() => {}) // offline before the words were ever loaded: English until the next open
    return () => {
      live = false
      stop?.()
    }
  }, [language])
  return null
}

function translatePage(words: Map<string, string>, language: Language) {
  const swapped = new Map<Text, { from: string; to: string }>()
  const swap = (node: Text) => {
    const word = node.data.trim()
    const to = words.get(word)
    const parent = node.parentElement
    if (!to || !parent || parent.closest('[translate="no"], script, style, textarea')) return
    // Part of a longer line ("Day 22 of 31"): half a sentence in each language reads worse than either.
    if ([...parent.childNodes].some(n => n !== node && n instanceof Text && n.data.trim())) return
    const from = node.data
    node.data = from.replace(word, () => to)
    swapped.set(node, { from, to: node.data })
    parent.lang = language // read out in the right voice
  }
  const visit = (root: Node) => {
    if (root instanceof Text) return swap(root)
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    while (walker.nextNode()) swap(walker.currentNode as Text)
  }
  visit(document.body)
  const observer = new MutationObserver(changes => {
    for (const c of changes) {
      if (c.type === 'characterData') {
        const node = c.target as Text
        // React put new text here; our own swap needs nothing more.
        if (swapped.get(node)?.to === node.data) continue
        swapped.delete(node)
        node.parentElement?.removeAttribute('lang')
        swap(node)
      } else {
        c.addedNodes.forEach(visit)
        for (const node of swapped.keys()) if (!node.isConnected) swapped.delete(node)
      }
    }
  })
  observer.observe(document.body, { childList: true, subtree: true, characterData: true })
  return () => {
    observer.disconnect()
    for (const [node, { from, to }] of swapped) {
      if (node.data === to) node.data = from
      node.parentElement?.removeAttribute('lang')
    }
  }
}
