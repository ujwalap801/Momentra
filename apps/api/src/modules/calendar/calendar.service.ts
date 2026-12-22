import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  randomUUID,
} from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import { z } from 'zod';
import { DatabaseService } from '../database/database.service';

const SCOPE = 'https://www.googleapis.com/auth/calendar.events';
const id = z.string().uuid();
const proposalSchema = z
  .object({
    requestId: id,
    title: z.string().trim().min(1).max(200),
    description: z.string().trim().max(5000).default(''),
    startAt: z.string().datetime({ offset: true }),
    endAt: z.string().datetime({ offset: true }),
    timezone: z.string().min(1).max(100),
    reminderId: id.nullable().optional(),
  })
  .strict();
type EventInput = z.infer<typeof proposalSchema>;
type Tokens = {
  refreshToken: string;
  accessToken?: string;
  expiresAt?: number;
};

@Injectable()
export class CalendarService {
  private readonly secret = new TextEncoder().encode(
    process.env.JWT_SECRET ?? '',
  );
  constructor(private readonly db: DatabaseService) {}
  private config() {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    const callback = process.env.GOOGLE_CALENDAR_CALLBACK_URL;
    const key = process.env.TOKEN_ENCRYPTION_KEY;
    if (
      !clientId ||
      !clientSecret ||
      !callback ||
      !key ||
      !process.env.JWT_SECRET
    )
      throw new ServiceUnavailableException(
        'Calendar integration is not configured',
      );
    const bytes = /^[0-9a-f]{64}$/i.test(key)
      ? Buffer.from(key, 'hex')
      : Buffer.from(key, 'base64');
    if (bytes.length !== 32)
      throw new ServiceUnavailableException(
        'Calendar token key must be 32 bytes',
      );
    return { clientId, clientSecret, callback, key: bytes };
  }
  private encrypt(tokens: Tokens) {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.config().key, iv);
    const value = Buffer.concat([
      cipher.update(JSON.stringify(tokens)),
      cipher.final(),
    ]);
    return [iv, cipher.getAuthTag(), value]
      .map((part) => part.toString('base64url'))
      .join('.');
  }
  private decrypt(value: string): Tokens {
    const [iv, tag, data] = value.split('.');
    if (!iv || !tag || !data)
      throw new ServiceUnavailableException('Calendar credentials are invalid');
    const decipher = createDecipheriv(
      'aes-256-gcm',
      this.config().key,
      Buffer.from(iv, 'base64url'),
    );
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return JSON.parse(
      Buffer.concat([
        decipher.update(Buffer.from(data, 'base64url')),
        decipher.final(),
      ]).toString(),
    ) as Tokens;
  }
  parseId(value: string) {
    if (!id.safeParse(value).success)
      throw new BadRequestException('Invalid ID');
    return value;
  }
  parseProposal(value: unknown) {
    const result = proposalSchema.safeParse(value);
    if (!result.success)
      throw new BadRequestException('Invalid calendar event');
    const input = result.data;
    const start = new Date(input.startAt),
      end = new Date(input.endAt);
    if (
      start <= new Date() ||
      end <= start ||
      end.getTime() - start.getTime() > 86_400_000
    )
      throw new BadRequestException('Calendar event time range is invalid');
    try {
      new Intl.DateTimeFormat('en', { timeZone: input.timezone });
    } catch {
      throw new BadRequestException('Invalid timezone');
    }
    return input;
  }
  async connect(userId: string) {
    const config = this.config();
    const state = randomBytes(32).toString('base64url');
    const verifier = randomBytes(48).toString('base64url');
    const cookie = await new SignJWT({ sub: userId, state, verifier })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuedAt()
      .setExpirationTime('10m')
      .sign(this.secret);
    const params = new URLSearchParams({
      client_id: config.clientId,
      redirect_uri: config.callback,
      response_type: 'code',
      scope: SCOPE,
      access_type: 'offline',
      prompt: 'consent',
      state,
      code_challenge: createHash('sha256').update(verifier).digest('base64url'),
      code_challenge_method: 'S256',
    });
    return {
      cookie,
      url: `https://accounts.google.com/o/oauth2/v2/auth?${params}`,
    };
  }
  async callback(code: string, state: string, cookie: string) {
    const config = this.config();
    let payload: { sub?: string; state?: unknown; verifier?: unknown };
    try {
      payload = (await jwtVerify(cookie, this.secret)).payload;
    } catch {
      throw new UnauthorizedException('Calendar authorization expired');
    }
    if (
      !payload.sub ||
      payload.state !== state ||
      typeof payload.verifier !== 'string'
    )
      throw new UnauthorizedException('Invalid Calendar state');
    const response = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: config.clientId,
        client_secret: config.clientSecret,
        redirect_uri: config.callback,
        grant_type: 'authorization_code',
        code_verifier: payload.verifier,
      }).toString(),
    });
    if (!response.ok)
      throw new UnauthorizedException('Calendar authorization failed');
    const result = (await response.json()) as {
      refresh_token?: string;
      access_token?: string;
      expires_in?: number;
      scope?: string;
    };
    if (!result.refresh_token || !result.scope?.split(' ').includes(SCOPE))
      throw new UnauthorizedException('Calendar permission was not granted');
    const encryptedTokens = this.encrypt({
      refreshToken: result.refresh_token,
      accessToken: result.access_token,
      expiresAt: Date.now() + (result.expires_in ?? 3600) * 1000,
    });
    await this.db.integrationAccount.upsert({
      where: {
        userId_provider: { userId: payload.sub, provider: 'google-calendar' },
      },
      create: {
        userId: payload.sub,
        provider: 'google-calendar',
        encryptedTokens,
        scopes: SCOPE,
      },
      update: { encryptedTokens, scopes: SCOPE },
    });
  }
  async status(userId: string) {
    return {
      connected: Boolean(
        await this.db.integrationAccount.findUnique({
          where: { userId_provider: { userId, provider: 'google-calendar' } },
          select: { id: true },
        }),
      ),
    };
  }
  async disconnect(userId: string) {
    const account = await this.db.integrationAccount.findUnique({
      where: { userId_provider: { userId, provider: 'google-calendar' } },
    });
    if (!account) return;
    const token = this.decrypt(account.encryptedTokens).refreshToken;
    await this.db.integrationAccount.delete({ where: { id: account.id } });
    await fetch('https://oauth2.googleapis.com/revoke', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token }).toString(),
    }).catch(() => undefined);
  }
  async propose(userId: string, input: EventInput) {
    if (!(await this.status(userId)).connected)
      throw new ConflictException('Connect Google Calendar first');
    if (
      input.reminderId &&
      !(await this.db.reminder.findFirst({
        where: { id: input.reminderId, userId },
        select: { id: true },
      }))
    )
      throw new NotFoundException('Reminder not found');
    const proposal = await this.db.actionProposal.upsert({
      where: { userId_requestId: { userId, requestId: input.requestId } },
      create: {
        userId,
        requestId: input.requestId,
        type: 'CALENDAR_EVENT',
        payload: input,
        expiresAt: new Date(Date.now() + 15 * 60_000),
      },
      update: {},
    });
    const original = proposal.payload as EventInput;
    if (
      original.title !== input.title ||
      original.description !== input.description ||
      original.startAt !== input.startAt ||
      original.endAt !== input.endAt ||
      original.timezone !== input.timezone ||
      (original.reminderId ?? null) !== (input.reminderId ?? null)
    )
      throw new ConflictException('Request ID was already used');
    return proposal;
  }
  async confirm(userId: string, proposalId: string) {
    const proposal = await this.db.actionProposal.findFirst({
      where: { id: proposalId, userId },
    });
    if (!proposal) throw new NotFoundException('Proposal not found');
    if (proposal.status === 'PENDING' && proposal.expiresAt < new Date())
      throw new ConflictException('Proposal expired');
    if (!(await this.status(userId)).connected)
      throw new ConflictException('Connect Google Calendar first');
    const operationId = randomUUID();
    const externalId = createHash('sha256').update(operationId).digest('hex');
    const event = await this.db.$transaction(async (tx) => {
      const input = proposal.payload as EventInput;
      const created = await tx.calendarEvent.upsert({
        where: { proposalId },
        create: {
          userId,
          proposalId,
          reminderId: input.reminderId ?? null,
          externalId,
          operationId,
        },
        update: {},
      });
      await tx.actionProposal.update({
        where: { id: proposalId },
        data: { status: 'CONFIRMED' },
      });
      return created;
    });
    return event;
  }
  list(userId: string) {
    return this.db.calendarEvent.findMany({
      where: { userId },
      include: { proposal: { select: { payload: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }
  private async accessToken(userId: string) {
    const account = await this.db.integrationAccount.findUnique({
      where: { userId_provider: { userId, provider: 'google-calendar' } },
    });
    if (!account)
      throw new ConflictException('Google Calendar is disconnected');
    const tokens = this.decrypt(account.encryptedTokens);
    if (tokens.accessToken && (tokens.expiresAt ?? 0) > Date.now() + 60_000)
      return tokens.accessToken;
    const config = this.config();
    const response = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: config.clientId,
        client_secret: config.clientSecret,
        refresh_token: tokens.refreshToken,
        grant_type: 'refresh_token',
      }).toString(),
    });
    if (!response.ok)
      throw new ServiceUnavailableException(
        'Calendar authorization needs renewal',
      );
    const result = (await response.json()) as {
      access_token?: string;
      expires_in?: number;
    };
    if (!result.access_token)
      throw new ServiceUnavailableException('Calendar authorization failed');
    await this.db.integrationAccount.update({
      where: { id: account.id },
      data: {
        encryptedTokens: this.encrypt({
          ...tokens,
          accessToken: result.access_token,
          expiresAt: Date.now() + (result.expires_in ?? 3600) * 1000,
        }),
      },
    });
    return result.access_token;
  }
  private async googleErrorReason(response: Response) {
    const body = (await response.json().catch(() => null)) as {
      error?: { status?: unknown; errors?: { reason?: unknown }[] };
    } | null;
    const reason = body?.error?.errors?.[0]?.reason;
    if (typeof reason === 'string' && reason.trim())
      return `: ${reason.trim().slice(0, 60)}`;
    const status = body?.error?.status;
    if (typeof status === 'string' && status.trim())
      return `: ${status.trim().slice(0, 60)}`;
    return '';
  }
  async syncPending() {
    const events = await this.db.calendarEvent.findMany({
      where: { status: 'PENDING' },
      include: { proposal: true },
      take: 20,
      orderBy: { createdAt: 'asc' },
    });
    for (const event of events) {
      try {
        const token = await this.accessToken(event.userId);
        const input = event.proposal.payload as EventInput;
        const url = `https://www.googleapis.com/calendar/v3/calendars/primary/events/${event.externalId}`;
        const headers = { authorization: `Bearer ${token}` };
        const prior = await fetch(url, { headers });
        if (prior.ok) {
          const body = (await prior.json()) as {
            extendedProperties?: { private?: { momentraOperationId?: string } };
          };
          if (
            body.extendedProperties?.private?.momentraOperationId !==
            event.operationId
          )
            throw new ConflictException('Calendar event ID conflict');
        } else if (prior.status === 404) {
          const created = await fetch(
            'https://www.googleapis.com/calendar/v3/calendars/primary/events',
            {
              method: 'POST',
              headers: { ...headers, 'content-type': 'application/json' },
              body: JSON.stringify({
                id: event.externalId,
                summary: input.title,
                description: input.description,
                start: { dateTime: input.startAt, timeZone: input.timezone },
                end: { dateTime: input.endAt, timeZone: input.timezone },
                extendedProperties: {
                  private: { momentraOperationId: event.operationId },
                },
              }),
            },
          );
          if (!created.ok && created.status !== 409)
            throw new Error(
              `Calendar write failed (${created.status}${await this.googleErrorReason(created)})`,
            );
          if (created.status === 409) continue;
        } else
          throw new Error(
            `Calendar lookup failed (${prior.status}${await this.googleErrorReason(prior)})`,
          );
        await this.db.calendarEvent.update({
          where: { id: event.id },
          data: { status: 'SYNCED', error: null },
        });
      } catch (error) {
        await this.db.calendarEvent.update({
          where: { id: event.id },
          data: {
            error:
              error instanceof Error
                ? error.message.slice(0, 200)
                : 'Calendar sync failed',
          },
        });
      }
    }
  }
}
