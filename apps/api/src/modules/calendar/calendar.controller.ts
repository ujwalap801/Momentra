import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import {
  AuthGuard,
  readCookie,
  type AuthenticatedRequest,
} from '../auth/auth.guard';
import type { CookieResponse, RequestWithCookies } from '../auth/http.types';
import { secureCookieAttribute } from '../auth/cookie-security';
import { CalendarService } from './calendar.service';
import { Limit, RateLimitGuard } from '../security/rate-limit.guard';

@Controller('integrations/google-calendar')
export class CalendarIntegrationController {
  constructor(private readonly calendar: CalendarService) {}
  @UseGuards(AuthGuard) @Get('connect') async connect(
    @Req() request: AuthenticatedRequest,
    @Res() response: CookieResponse,
  ) {
    const result = await this.calendar.connect(request.userId!);
    response.setHeader(
      'Set-Cookie',
      `mc_calendar_oauth=${result.cookie}; HttpOnly; Path=/api/v1/integrations/google-calendar; SameSite=Lax; Max-Age=600${secureCookieAttribute()}`,
    );
    response.redirect(result.url);
  }
  @Get('callback') async callback(
    @Query('code') code: string,
    @Query('state') state: string,
    @Req() request: RequestWithCookies,
    @Res() response: CookieResponse,
  ) {
    const cookie = readCookie(request.headers.cookie, 'mc_calendar_oauth');
    if (!code || !state || !cookie)
      throw new UnauthorizedException('Calendar callback is invalid');
    await this.calendar.callback(code, state, cookie);
    response.setHeader(
      'Set-Cookie',
      `mc_calendar_oauth=; HttpOnly; Path=/api/v1/integrations/google-calendar; SameSite=Lax; Max-Age=0${secureCookieAttribute()}`,
    );
    response.redirect(
      `${process.env.WEB_ORIGIN ?? 'http://localhost:5173'}/app/calendar`,
    );
  }
  @UseGuards(AuthGuard) @Get() status(@Req() request: AuthenticatedRequest) {
    return this.calendar.status(request.userId!);
  }
  @UseGuards(AuthGuard) @Delete() @HttpCode(204) disconnect(
    @Req() request: AuthenticatedRequest,
  ) {
    return this.calendar.disconnect(request.userId!);
  }
}

@UseGuards(AuthGuard, RateLimitGuard)
@Controller('calendar/events')
export class CalendarEventsController {
  constructor(private readonly calendar: CalendarService) {}
  @Get() list(@Req() request: AuthenticatedRequest) {
    return this.calendar.list(request.userId!);
  }
  @Limit('calendar') @Post('proposals') propose(
    @Req() request: AuthenticatedRequest,
    @Body() body: unknown,
  ) {
    return this.calendar.propose(
      request.userId!,
      this.calendar.parseProposal(body),
    );
  }
}

@UseGuards(AuthGuard, RateLimitGuard)
@Controller('actions')
export class ActionsController {
  constructor(private readonly calendar: CalendarService) {}
  @Limit('calendar') @Post(':id/confirm') @HttpCode(200) confirm(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
  ) {
    return this.calendar.confirm(request.userId!, this.calendar.parseId(id));
  }
}
