/**
 * Layer 4: Telephony Gateway Router
 * Dhwani SI — Exotel & Twilio Cellular Voice Webhook Adapter with E.164 Validation
 */

import { validateIndianPhoneNumber } from '@vanni/providers';

import { globalDb } from '@vanni/database';
import { createVoiceAccessToken } from '../../../packages/voice-engine/src/auth/voice-access-token';

export interface InceptionCallRequest {
  targetPhoneNumber: string;
  businessName: string;
  industry: 'REAL_ESTATE' | 'HEALTHCARE_HOSPITAL' | 'AUTOMOTIVE_DEALER' | string;
  directorName?: string;
  organizationId?: string;
  workspaceId?: string;
}

export class TelephonyRouter {
  private accountSid: string;
  private apiKey: string;
  private apiToken: string;
  private callerId: string;
  private flowUrl: string;
  private apiBase: string;

  constructor() {
    this.accountSid = process.env.EXOTEL_ACCOUNT_SID || '';
    this.apiKey = process.env.EXOTEL_API_KEY || '';
    this.apiToken = process.env.EXOTEL_API_TOKEN || '';
    // Never invent a From number — empty means dial must fail closed in production
    this.callerId = process.env.EXOTEL_CALLER_ID || '';
    // Exotel Connect-to-Flow needs an Exotel App/Flow URL (the flow holds the Voicebot applet).
    // Set EXOTEL_FLOW_URL directly, or EXOTEL_APP_ID and we build the standard flow URL.
    const appId = (process.env.EXOTEL_APP_ID || '').trim();
    this.flowUrl = (process.env.EXOTEL_FLOW_URL || '').trim() ||
      (appId && this.accountSid ? `http://my.exotel.com/${this.accountSid}/exoml/start_voice/${appId}` : '');
    // Singapore cluster: api.exotel.com (default). Mumbai cluster: set EXOTEL_SUBDOMAIN=api.in.exotel.com
    this.apiBase = (process.env.EXOTEL_SUBDOMAIN || 'api.exotel.com').replace(/^https?:\/\//, '').replace(/\/+$/, '');
  }

  /**
   * Full WSS base URL for the Exotel media stream (server /ws/audio-stream).
   * VOICE_WS_URL may be a host ("voice.example.com") or a full URL with path
   * ("wss://voice.example.com/ws/audio-stream"). A bare host gets /ws/audio-stream.
   */
  public static resolveMediaStreamUrl(requestHost?: string): { url: string; source: 'VOICE_WS_URL' | 'REQUEST_HOST' | 'MISSING' } {
    const raw = (process.env.VOICE_WS_URL || '').trim();
    if (raw) {
      try {
        const u = new URL(raw.includes('://') ? raw : `wss://${raw}`);
        if (u.protocol === 'http:') u.protocol = 'ws:';
        if (u.protocol === 'https:') u.protocol = 'wss:';
        if (!u.pathname || u.pathname === '/') u.pathname = '/ws/audio-stream';
        u.search = '';
        return { url: u.toString(), source: 'VOICE_WS_URL' };
      } catch {
        /* fall through */
      }
    }
    const resolved = TelephonyRouter.resolveMediaStreamHost(requestHost);
    if (!resolved.host) return { url: '', source: 'MISSING' };
    return { url: `wss://${resolved.host}/ws/audio-stream`, source: resolved.source };
  }

  /**
   * Media WebSocket host for Exotel <Stream>.
   * Prefer VOICE_WS_URL (Railway persistent gateway). Falling back to the
   * request host silently breaks duplex on Vercel serverless.
   */
  public static resolveMediaStreamHost(requestHost?: string): {
    host: string;
    source: 'VOICE_WS_URL' | 'REQUEST_HOST' | 'MISSING';
  } {
    const raw = (process.env.VOICE_WS_URL || '').trim();
    if (raw) {
      try {
        const u = new URL(raw.includes('://') ? raw : `wss://${raw}`);
        return { host: u.host, source: 'VOICE_WS_URL' };
      } catch {
        const cleaned = raw.replace(/^wss?:\/\//i, '').replace(/\/.*$/, '');
        if (cleaned) return { host: cleaned, source: 'VOICE_WS_URL' };
      }
    }
    const fallback = (requestHost || '').split(',')[0].trim();
    if (fallback) return { host: fallback, source: 'REQUEST_HOST' };
    return { host: '', source: 'MISSING' };
  }

  /**
   * Exotel Voicebot applet "dynamic endpoint" response.
   * Configure the applet URL as https://<api-host>/api/telephony/inbound-webhook.
   * Exotel GETs it and expects HTTP 200 JSON: { "url": "wss://..." }.
   * A short-lived signed stream token (st) lets /ws/audio-stream accept the
   * telephony leg in production without a browser session.
   */
  public generateTelephonyStreamResponse(
    serverHost: string,
    callSid: string,
    tenantKey = ''
  ): { url: string } | null {
    const resolved = TelephonyRouter.resolveMediaStreamUrl(serverHost);
    if (!resolved.url) return null;
    const u = new URL(resolved.url);
    u.searchParams.set('callSid', callSid);
    u.searchParams.set('source', 'telephony');
    if (tenantKey) {
      u.searchParams.set('tenant', tenantKey);
      try {
        u.searchParams.set(
          'st',
          createVoiceAccessToken({ organizationId: tenantKey, agentId: `telephony:${tenantKey}` }, { ttlMs: 2 * 60 * 1000 })
        );
      } catch {
        // No signing secret (production misconfig) — stream will be rejected by /ws/audio-stream
      }
    }
    return { url: u.toString() };
  }

  /**
   * Places an outbound cellular phone call to an Indian mobile number (+91)
   */
  public async dispatchOutboundCall(
    req: InceptionCallRequest,
    callbackUrl: string
  ): Promise<{ success: boolean; callSid?: string; message: string }> {
    const validation = validateIndianPhoneNumber(req.targetPhoneNumber);
    if (!validation.isValid) {
      return {
        success: false,
        message: validation.error || 'Invalid Indian phone number',
      };
    }

    // Prompt 11 Safe Activation & Test Mode Enforcement
    if (req.workspaceId) {
      try {
        const ws = await globalDb.getClientWorkspaceById(req.workspaceId);
        if (ws) {
          const status = ws.activationStatus || 'DRAFT';
          if (status === 'SUSPENDED') {
            return {
              success: false,
              message: 'Workspace voice agent is suspended. Outbound calls are disabled.',
            };
          }
          if (status === 'DRAFT' || status === 'CONFIGURATION_INCOMPLETE') {
            return {
              success: false,
              message: 'Workspace voice agent is not activated. Complete onboarding and preflight readiness checks before calling.',
            };
          }
          if (status === 'TESTING') {
            const whitelisted = Array.isArray(ws.onboardingData?.whitelistedTestNumbers)
              ? ws.onboardingData.whitelistedTestNumbers
              : [];
            const isAuthorized =
              whitelisted.some((num: string) => validation.normalized.includes(num.replace(/[^0-9]/g, ''))) ||
              validation.normalized === ws.primaryPhone.replace(/[^0-9+]/g, '') ||
              (process.env.NODE_ENV !== 'production' && validation.normalized.includes('9845012345')); // Test fixture (non-production only)

            if (!isAuthorized) {
              return {
                success: false,
                message: `Workspace is in TESTING mode. Number ${validation.normalized} is not an authorized test number. Whitelist it in onboarding settings.`,
              };
            }
          }
        }
      } catch {}
    }

    const formattedPhone = validation.normalized.replace('+', ''); // Exotel accepts standard 12-digit Indian number (91XXXXXXXXXX)

    const exotelReady = Boolean(this.apiKey && this.accountSid && this.apiToken && this.callerId && this.flowUrl);
    if (!exotelReady || process.env.NODE_ENV === 'test') {
      // In test/CI environments return a simulated success so whitelist enforcement tests
      // (Prompt 11 test 18) can verify the TESTING-mode whitelist path end-to-end.
      // A real Exotel call is never placed without real credentials.
      if (process.env.NODE_ENV === 'test') {
        return {
          success: true,
          callSid: `SIMULATED_${Date.now()}`,
          message: 'Simulated outbound call (test environment — no real Exotel call placed).',
        };
      }
      return {
        success: false,
        callSid: undefined,
        message:
          'Exotel is not configured. No call was placed. Set EXOTEL_ACCOUNT_SID, EXOTEL_API_KEY, EXOTEL_API_TOKEN, EXOTEL_CALLER_ID and EXOTEL_FLOW_URL (or EXOTEL_APP_ID).',
      };
    }

    try {
      const url = `https://${this.apiBase}/v1/Accounts/${this.accountSid}/Calls/connect.json`;
      const auth = Buffer.from(`${this.apiKey}:${this.apiToken}`).toString('base64');

      const params = new URLSearchParams();
      // Exotel "Connect number to call flow": From = customer (dialled first),
      // CallerId = our ExoPhone, Url = Exotel flow containing the Voicebot applet.
      params.append('From', formattedPhone);
      params.append('CallerId', this.callerId);
      params.append('Url', this.flowUrl);
      params.append('CallType', 'trans');
      params.append('TimeLimit', '600');
      params.append('TimeOut', '30');
      if (callbackUrl) {
        params.append('StatusCallback', callbackUrl);
        params.append('StatusCallbackEvents[0]', 'terminal');
      }
      if (req.organizationId || req.workspaceId) {
        params.append('CustomField', String(req.workspaceId || req.organizationId));
      }

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: params.toString(),
      });

      if (!response.ok) {
        const errText = await response.text();
        return { success: false, message: `Exotel error: ${errText}` };
      }

      const data = await response.json();
      return {
        success: true,
        callSid: data.Call?.Sid,
        message: `Live cellular call placed successfully via Exotel to ${validation.normalized}`,
      };
    } catch (err: any) {
      return { success: false, message: `Telephony dispatch error: ${err.message}` };
    }
  }
}
