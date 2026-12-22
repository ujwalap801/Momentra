import {
  Body,
  Controller,
  Get,
  Param,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard, type AuthenticatedRequest } from '../auth/auth.guard';
import { JournalsService } from './journals.service';

@UseGuards(AuthGuard)
@Controller('journals')
export class JournalsController {
  constructor(private readonly journals: JournalsService) {}

  @Get() list(@Req() request: AuthenticatedRequest) {
    return this.journals.list(request.userId!);
  }

  @Get(':date') get(
    @Req() request: AuthenticatedRequest,
    @Param('date') date: string,
  ) {
    return this.journals.get(request.userId!, date);
  }

  @Put(':date') save(
    @Req() request: AuthenticatedRequest,
    @Param('date') date: string,
    @Body() body: unknown,
  ) {
    return this.journals.save(
      request.userId!,
      date,
      this.journals.parseContent(body),
    );
  }
}
