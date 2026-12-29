import { NextRequest, NextResponse } from 'next/server';
import { verifyWhatsAppSignature } from '@/lib/security/webhooks';
import { logSecurityEvent } from '@/lib/security/audit';

/**
 * Meta WhatsApp Cloud API webhook verification handshake (GET).
 */
export async function GET(request: NextRequest) {
  const mode = request.nextUrl.searchParams.get('hub.mode');
  const token = request.nextUrl.searchParams.get('hub.verify_token');
  const challenge = request.nextUrl.searchParams.get('hub.challenge');

  if (mode === 'subscribe' && token && token === process.env.WHATSAPP_VERIFY_TOKEN) {
    return new NextResponse(challenge ?? '', { status: 200 });
  }
  return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
}

/**
 * Heuristic check warning farmers if they accidentally share their home/residential
 * WhatsApp pin inside dense Greater Hyderabad urban core instead of their farm parcel.
 */
function isLikelyResidentialCorePin(lat: number, lng: number): boolean {
  return lat >= 17.34 && lat <= 17.50 && lng >= 78.36 && lng <= 78.55;
}

/**
 * Cryptographically verified Meta WhatsApp intake webhook (X-Hub-Signature-256).
 * Handles Telugu voice-note intake stub & location pin residential-area check.
 */
export async function POST(request: NextRequest) {
  const clientIp =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';
  const rawBody = await request.text();
  const signature = request.headers.get('x-hub-signature-256');

  if (!verifyWhatsAppSignature(rawBody, signature)) {
    await logSecurityEvent({
      eventType: 'whatsapp_webhook_invalid_signature',
      resourceType: 'webhook',
      outcome: 'denied',
      clientIp,
    });
    return NextResponse.json({ error: 'Invalid X-Hub-Signature-256' }, { status: 401 });
  }

  const payload = JSON.parse(rawBody) as {
    entry?: Array<{
      changes?: Array<{
        value?: {
          messages?: Array<{
            id: string;
            from: string;
            type: string;
            audio?: { id: string; mime_type: string };
            location?: { latitude: number; longitude: number; name?: string };
          }>;
        };
      }>;
    }>;
  };

  const messages =
    payload.entry?.flatMap((e) => e.changes?.flatMap((c) => c.value?.messages ?? []) ?? []) ?? [];

  const actions: Array<Record<string, unknown>> = [];

  for (const msg of messages) {
    if (msg.type === 'audio' && msg.audio) {
      // Telugu voice-note transcription & structured listing intake stub
      actions.push({
        messageId: msg.id,
        action: 'telugu_voice_note_queued',
        mediaId: msg.audio.id,
        locale: 'te-IN',
      });
    } else if (msg.type === 'location' && msg.location) {
      const residentialWarning = isLikelyResidentialCorePin(
        msg.location.latitude,
        msg.location.longitude
      );
      actions.push({
        messageId: msg.id,
        action: residentialWarning ? 'warn_residential_pin_shared' : 'parcel_pin_captured',
        residentialWarning,
      });
    }
  }

  await logSecurityEvent({
    eventType: 'whatsapp_intake_processed',
    resourceType: 'webhook',
    outcome: 'allowed',
    clientIp,
    metadata: { messageCount: messages.length },
  });

  return NextResponse.json({ ok: true, actions });
}
