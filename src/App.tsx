import { useEffect, useRef, useState } from 'react'
import { MoreMenu, pillClass } from './components/MoreMenu'
import { Hint } from './components/Hint'
import { Tag } from './components/Tag'
import { applyMeta, t, tx } from './i18n'
import { startAnalytics, track } from './analytics'
import { emit, landing, live, sharePeak, store, trackLanding } from './share'
import { startGame } from './game'

const Q = new URLSearchParams(location.search)
const SHOT = Q.has('shot')
const OG = Q.get('shot') === 'og'

/** the gift a recipient's melon arrives with: ?m=1 (the middle left for you) or ?m=0 (eaten); anything else is ignored */
function giftOf(): 0 | 1 | null {
  if (!landing.recipient) return null
  const v = Q.get('m')
  return v === '1' ? 1 : v === '0' ? 0 : null
}

type Line = { text: string; id: number }

export default function App() {
  const ref = useRef<HTMLCanvasElement>(null)
  const [touched, setTouched] = useState(false)
  const [line, setLine] = useState<Line | null>(null)
  const [count, setCount] = useState(0)
  const [bowl, setBowl] = useState(false)
  const lineTimer = useRef<number | undefined>(undefined)
  const gift = SHOT ? null : giftOf()

  useEffect(() => {
    applyMeta('scoop')
    if (!SHOT) {
      startAnalytics('scoop')
      trackLanding()
    }
    const g = startGame(
      ref.current!,
      {
        onFirst() {
          setTouched(true)
          track('play_start')
        },
        onLine(key) {
          setLine({ text: tx(key), id: Date.now() + Math.random() })
          window.clearTimeout(lineTimer.current)
          lineTimer.current = window.setTimeout(() => setLine(null), 3400)
        },
        onCount: setCount,
        onPeak(data, snap, dot) {
          sharePeak('scoop', { snap, data })
          if (dot) {
            store.dot = true
            emit()
          }
        },
        onData(fn, snap) {
          live.data = fn
          live.snap = snap
        },
        onBowl: setBowl,
      },
      gift,
    )
    return () => g.dispose()
  }, [])

  return (
    <>
      <canvas ref={ref} />
      {OG && (
        <div className="pointer-events-none fixed inset-y-0 left-0 flex w-[42%] flex-col justify-center gap-3 pl-[5%] text-[#3A1418]">
          <div className="text-[60px] font-extrabold leading-none tracking-tight">{t('name_scoop')}</div>
          <div className="max-w-[18ch] text-[24px] leading-snug text-[#3A1418]/75">{t('share_scoop').replace(/[:：]$/, '')}</div>
          <div className="mt-2 font-mono text-[18px] text-[#1F5B2E]">scoop.integ.life</div>
        </div>
      )}
      {!SHOT && count > 0 && (
        <div className="pointer-events-none fixed inset-x-0 top-3 z-10 flex justify-center select-none">
          <span className={`${pillClass('scoop')} tabular-nums`}>{t('scoop_count', { n: count })}</span>
        </div>
      )}
      {!SHOT && line && (
        <div key={line.id} className="scoop-line pointer-events-none fixed inset-x-0 bottom-[5.5rem] z-10 flex justify-center px-6 select-none">
          <span className="max-w-[340px] rounded-2xl bg-[#FFFDF7]/88 px-3.5 py-1.5 text-center text-[16px] font-medium tracking-wide text-[#3A1418]/90 shadow-[0_4px_14px_rgba(74,40,30,.14)]">{line.text}</span>
        </div>
      )}
      {!SHOT && bowl && !line && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[5.5rem] z-10 flex justify-center px-6 select-none">
          <span className="animate-pulse rounded-2xl bg-[#FFFDF7]/80 px-3.5 py-1.5 text-[15px] text-[#3A1418]/75">{t('scoop_next')}</span>
        </div>
      )}
      {!SHOT && <Hint text={t('hint_scoop')} hidden={touched} toy="scoop" />}
      {gift !== null && <Tag text={t(gift ? 'scoop_tag1' : 'scoop_tag0')} className="top-16" paper="bg-[#FFFDF2] text-[#3A1418]" />}
      {!SHOT && <MoreMenu current="scoop" />}
    </>
  )
}
