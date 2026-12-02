import Retell from 'retell-sdk'

export const dynamic = 'force-dynamic'

const ALLOWED_ORIGINS = [
  'https://coffee-cs.vercel.app',
  'http://localhost:3000',
]

function isAllowedOrigin(origin: string): boolean {
  if (ALLOWED_ORIGINS.includes(origin)) return true
  if (process.env.NODE_ENV === 'development' && /^http:\/\/[^/]+:3000$/.test(origin)) {
    return true
  }
  return false
}

export async function POST(req: Request) {
  // Block requests from unknown origins
  const origin = req.headers.get('origin') ?? ''
  if (!isAllowedOrigin(origin)) {
    console.warn('[retell/token] Blocked request from origin:', origin)
    return Response.json({ data: null, error: 'Forbidden' }, { status: 403 })
  }

  try {
    const { agentId } = await req.json() as { agentId: string }
    if (!agentId) {
      return Response.json({ data: null, error: 'agentId required' }, { status: 400 })
    }

    const apiKey = process.env.RETELL_API_KEY_PRIVATE
    if (!apiKey) {
      return Response.json({ data: null, error: 'Retell not configured' }, { status: 503 })
    }

    const client = new Retell({ apiKey })
    const webCall = await client.call.createWebCall({ agent_id: agentId })

    return Response.json({
      data: {
        accessToken: webCall.access_token,
        callId: webCall.call_id,
        transport: webCall.transport,
        iceServers: webCall.ice_servers,
      },
      error: null,
    })
  } catch (err) {
    console.error('[retell/token] Failed to create call token:', err)
    return Response.json({ data: null, error: 'Failed to create call token' }, { status: 500 })
  }
}
