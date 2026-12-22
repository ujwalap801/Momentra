import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard, type AuthenticatedRequest } from '../auth/auth.guard';
import { RemindersService } from './reminders.service';
import { Limit, RateLimitGuard } from '../security/rate-limit.guard';

@UseGuards(AuthGuard, RateLimitGuard)
@Controller('reminders')
export class RemindersController {
  constructor(private readonly reminders: RemindersService) {}
  @Get() list(@Req() request: AuthenticatedRequest) {
    return this.reminders.list(request.userId!);
  }
  @Limit('reminder') @Post() create(
    @Req() request: AuthenticatedRequest,
    @Body() body: unknown,
  ) {
    return this.reminders.create(
      request.userId!,
      this.reminders.parseCreate(body),
    );
  }
  @Patch(':id') update(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.reminders.update(
      request.userId!,
      this.reminders.parseId(id),
      this.reminders.parseUpdate(body),
    );
  }
  @Post(':id/complete') @HttpCode(200) complete(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
  ) {
    return this.reminders.complete(request.userId!, this.reminders.parseId(id));
  }
  @Delete(':id') @HttpCode(204) cancel(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
  ) {
    return this.reminders.cancel(request.userId!, this.reminders.parseId(id));
  }
}
