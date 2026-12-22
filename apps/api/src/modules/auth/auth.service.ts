import { Injectable, UnauthorizedException } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { SignJWT, createRemoteJWKSet, jwtVerify } from 'jose';
import { readAuthConfig } from '@momentra/config';
import { DatabaseService } from '../database/database.service';

const GOOGLE_ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];
const GOOGLE_KEYS = createRemoteJWKSet(
  new URL('https://www.googleapis.com/oauth2/v3/certs'),
);

@Injectable()
export class AuthService {
  private readonly config = readAuthConfig(process.env);
  private readonly secret = new TextEncoder().encode(this.config.jwtSecret);
  constructor(private readonly database: DatabaseService) {}

  async createOauthState() {
    const state = randomBytes(32).toString('base64url');
    const verifier = randomBytes(48).toString('base64url');
    const challenge = createHash('sha256').update(verifier).digest('base64url');
    const cookie = await new SignJWT({ state, verifier })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuedAt()
      .setExpirationTime('10m')
      .sign(this.secret);
    const params = new URLSearchParams({
      client_id: this.config.googleClientId,
      redirect_uri: this.config.googleCallbackUrl,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      code_challenge: challenge,
      code_challenge_method: 'S256',
    });
    return {
      cookie,
      authorizationUrl: `https://accounts.google.com/o/oauth2/v2/auth?${params}`,
    };
  }

  async completeGoogleLogin(code: string, state: string, stateCookie: string) {
    const { payload } = await jwtVerify(stateCookie, this.secret);
    if (payload.state !== state || typeof payload.verifier !== 'string')
      throw new UnauthorizedException('Invalid OAuth state');
    const response = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: this.config.googleClientId,
        client_secret: this.config.googleClientSecret,
        redirect_uri: this.config.googleCallbackUrl,
        grant_type: 'authorization_code',
        code_verifier: payload.verifier,
      }).toString(),
    });
    if (!response.ok)
      throw new UnauthorizedException('Google authorization failed');
    const tokens = (await response.json()) as { id_token?: string };
    if (!tokens.id_token)
      throw new UnauthorizedException(
        'Google did not return an identity token',
      );
    const verified = await jwtVerify(tokens.id_token, GOOGLE_KEYS, {
      audience: this.config.googleClientId,
      issuer: GOOGLE_ISSUERS,
    });
    const email = verified.payload.email;
    const subject = verified.payload.sub;
    if (
      typeof email !== 'string' ||
      typeof subject !== 'string' ||
      verified.payload.email_verified !== true
    )
      throw new UnauthorizedException('Google account email is not verified');
    const user = await this.database.$transaction(async (tx) => {
      const profile = await tx.user.upsert({
        where: { email },
        create: {
          email,
          displayName:
            typeof verified.payload.name === 'string'
              ? verified.payload.name
              : null,
        },
        update: {
          displayName:
            typeof verified.payload.name === 'string'
              ? verified.payload.name
              : undefined,
        },
      });
      await tx.authAccount.upsert({
        where: {
          provider_providerSubject: {
            provider: 'google',
            providerSubject: subject,
          },
        },
        create: {
          userId: profile.id,
          provider: 'google',
          providerSubject: subject,
        },
        update: { userId: profile.id },
      });
      return profile;
    });
    return this.issueSession(user.id);
  }

  async issueSession(userId: string) {
    const refreshToken = randomBytes(48).toString('base64url');
    const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 30);
    await this.database.authSession.create({
      data: { userId, tokenHash: this.hash(refreshToken), expiresAt },
    });
    const accessToken = await new SignJWT({ sub: userId })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuedAt()
      .setExpirationTime('15m')
      .sign(this.secret);
    return { accessToken, refreshToken, refreshExpiresAt: expiresAt };
  }

  async refresh(refreshToken: string) {
    const existing = await this.database.authSession.findUnique({
      where: { tokenHash: this.hash(refreshToken) },
    });
    if (!existing || existing.revokedAt || existing.expiresAt <= new Date())
      throw new UnauthorizedException('Session is invalid or expired');
    await this.database.authSession.update({
      where: { id: existing.id },
      data: { revokedAt: new Date() },
    });
    return this.issueSession(existing.userId);
  }

  async revoke(refreshToken: string) {
    await this.database.authSession.updateMany({
      where: { tokenHash: this.hash(refreshToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async verifyAccess(accessToken: string) {
    try {
      const { payload } = await jwtVerify(accessToken, this.secret);
      if (typeof payload.sub !== 'string') throw new Error();
      return payload.sub;
    } catch {
      throw new UnauthorizedException('Authentication is required');
    }
  }

  private hash(token: string) {
    return createHash('sha256').update(token).digest('hex');
  }
}
