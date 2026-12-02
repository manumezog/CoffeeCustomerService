'use client'

import { useState, useEffect } from 'react'
import { RetellWebClient } from 'retell-client-js-sdk'

type CallState = 'idle' | 'connecting' | 'active' | 'ending'

export default function CallButton() {
  const [state, setState] = useState<CallState>('idle')
  const [client, setClient] = useState<RetellWebClient | null>(null)
  const [audioBlocked, setAudioBlocked] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const agentId = process.env.NEXT_PUBLIC_RETELL_AGENT_ID

  useEffect(() => {
    if (!agentId) return
    const retell = new RetellWebClient()

    retell.on('call_started', () => {
      setState('active')
      setErrorMsg(null)
    })
    retell.on('call_ready', () => {
      retell.startAudioPlayback().then(() => {
        setAudioBlocked(false)
      }).catch(() => {
        // Mobile browsers may block autoplay after async WebRTC setup; surface tap-to-unmute button
        setAudioBlocked(true)
      })
    })
    retell.on('call_ended', () => {
      setState('idle')
      setAudioBlocked(false)
    })
    retell.on('error', (err) => {
      console.error('[CallButton] Retell error:', err)
      setErrorMsg('Voice connection failed. Please try again.')
      setState('idle')
      setAudioBlocked(false)
    })

    setClient(retell)
    return () => { retell.stopCall() }
  }, [agentId])

  const startCall = async () => {
    if (!client || !agentId) return
    setErrorMsg(null)
    setAudioBlocked(false)

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setErrorMsg('Voice calls require HTTPS or localhost.')
      return
    }

    // Unlock Web Audio synchronously inside user gesture for mobile browsers
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (AudioCtx) {
        const ctx = new AudioCtx()
        void ctx.resume().then(() => ctx.close()).catch(() => {})
      }
    } catch {
      // Ignore if AudioContext is unavailable
    }

    setState('connecting')
    try {
      const res = await fetch('/api/retell/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agentId }),
      })
      const json = await res.json()
      if (!res.ok || !json.data?.accessToken) {
        throw new Error(json.error || `Token request failed (${res.status})`)
      }
      await client.startCall({
        accessToken: json.data.accessToken,
        callId: json.data.callId,
        transport: json.data.transport,
        iceServers: json.data.iceServers,
      })
    } catch (err) {
      console.error('[CallButton] Failed to start call:', err)
      setErrorMsg(err instanceof Error ? err.message : 'Failed to start call')
      setState('idle')
    }
  }

  const resumeAudio = async () => {
    if (!client) return
    try {
      await client.startAudioPlayback()
      setAudioBlocked(false)
    } catch (err) {
      console.error('[CallButton] Failed to resume audio:', err)
    }
  }

  const endCall = () => {
    setState('ending')
    setAudioBlocked(false)
    client?.stopCall()
  }

  if (!agentId) return null

  if (state === 'active') {
    return (
      <div className="flex flex-col items-start gap-2">
        <div className="flex items-center gap-2">
          <button
            onClick={endCall}
            className="flex items-center gap-2 bg-red-600 hover:bg-red-700 text-white px-5 py-3 rounded-full font-semibold transition animate-pulse"
          >
            <span className="w-2.5 h-2.5 bg-white rounded-full" />
            End Call
          </button>
          {audioBlocked && (
            <button
              onClick={resumeAudio}
              className="flex items-center gap-2 bg-amber-500 hover:bg-amber-600 text-white px-4 py-3 rounded-full font-semibold transition"
            >
              Tap for Audio
            </button>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <button
        onClick={startCall}
        disabled={state === 'connecting' || state === 'ending'}
        className="flex items-center gap-2 bg-ember hover:bg-orange-700 text-white px-5 py-3 rounded-full font-semibold transition disabled:opacity-60"
      >
        <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
          <path d="M2 3a1 1 0 011-1h2.153a1 1 0 01.986.836l.74 4.435a1 1 0 01-.54 1.06l-1.548.773a11.037 11.037 0 006.105 6.105l.774-1.548a1 1 0 011.059-.54l4.435.74a1 1 0 01.836.986V17a1 1 0 01-1 1h-2C7.82 18 2 12.18 2 5V3z" />
        </svg>
        {state === 'connecting' ? 'Connecting…' : 'Call Us'}
      </button>
      {errorMsg && (
        <p className="text-xs text-red-600" role="alert">{errorMsg}</p>
      )}
    </div>
  )
}
