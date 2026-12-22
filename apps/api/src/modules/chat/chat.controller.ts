import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard, type AuthenticatedRequest } from '../auth/auth.guard';
import { ChatService } from './chat.service';
import { Limit, RateLimitGuard } from '../security/rate-limit.guard';

@UseGuards(AuthGuard, RateLimitGuard)
@Controller('conversations')
export class ChatController {
  constructor(private readonly chat: ChatService) {}

  @Get() list(@Req() request: AuthenticatedRequest) {
    return this.chat.list(request.userId!);
  }
  @Post() create(@Req() request: AuthenticatedRequest) {
    return this.chat.create(request.userId!);
  }
  @Get(':id/messages') messages(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
  ) {
    return this.chat.messages(request.userId!, this.chat.parseId(id));
  }
  @Limit('chat') @Post(':id/messages') async answer(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.chat.answer(
      request.userId!,
      this.chat.parseId(id),
      this.chat.parseRequest(body),
    );
  }
}
