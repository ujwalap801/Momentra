import {
  Controller,
  Get,
  Post,
  Query,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { readCookie } from './auth.guard';
import { AuthService } from './auth.service';
import type { CookieResponse, RequestWithCookies } from './http.types';
import { secureCookieAttribute } from './cookie-security';

const accessCookie = (value: string) =>
  `mc_access=${value}; HttpOnly; Path=/; SameSite=Lax; Max-Age=900${secureCookieAttribute()}`;
const refreshCookie = (value: string, maxAge = 60 * 60 * 24 * 30) =>
  `mc_refresh=${value}; HttpOnly; Path=/api/v1/auth; SameSite=Strict; Max-Age=${maxAge}${secureCookieAttribute()}`;
const clearCookie = (name: string, path: string) =>
  `${name}=; HttpOnly; Path=${path}; SameSite=Lax; Max-Age=0${secureCookieAttribute()}`;

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}
  @Get('google') async google(@Res() response: CookieResponse) {
    const oauth = await this.auth.createOauthState();
    response.setHeader(
      'Set-Cookie',
      `mc_oauth=${oauth.cookie}; HttpOnly; Path=/api/v1/auth; SameSite=Lax; Max-Age=600${secureCookieAttribute()}`,
    );
    response.redirect(oauth.authorizationUrl);
  }
  @Get('google/callback') async callback(
    @Query('code') code: string,
    @Query('state') state: string,
    @Req() request: RequestWithCookies,
    @Res() response: CookieResponse,
  ) {
    const stateCookie = readCookie(request.headers.cookie, 'mc_oauth');
    if (!code || !state || !stateCookie)
      throw new UnauthorizedException('OAuth callback is invalid');
    const session = await this.auth.completeGoogleLogin(
      code,
      state,
      stateCookie,
    );
    response.setHeader('Set-Cookie', [
      `${clearCookie('mc_oauth', '/api/v1/auth')}`,
      accessCookie(session.accessToken),
      refreshCookie(session.refreshToken),
    ]);
    response.redirect(
      `${process.env.WEB_ORIGIN ?? 'http://localhost:5173'}/app/memories`,
    );
  }
  @Post('refresh') async refresh(
    @Req() request: RequestWithCookies,
    @Res({ passthrough: true }) response: CookieResponse,
  ) {
    const token = readCookie(request.headers.cookie, 'mc_refresh');
    if (!token) throw new UnauthorizedException('Refresh token is required');
    const session = await this.auth.refresh(token);
    response.setHeader('Set-Cookie', [
      accessCookie(session.accessToken),
      refreshCookie(session.refreshToken),
    ]);
    return { status: 'ok' };
  }
  @Post('logout') async logout(
    @Req() request: RequestWithCookies,
    @Res({ passthrough: true }) response: CookieResponse,
  ) {
    const token = readCookie(request.headers.cookie, 'mc_refresh');
    if (token) await this.auth.revoke(token);
    response.setHeader('Set-Cookie', [
      clearCookie('mc_access', '/'),
      clearCookie('mc_refresh', '/api/v1/auth'),
    ]);
    return { status: 'ok' };
  }
}
