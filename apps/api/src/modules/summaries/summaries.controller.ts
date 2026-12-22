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
import { SummariesService } from './summaries.service';

@UseGuards(AuthGuard)
@Controller('summaries')
export class SummariesController {
  constructor(private readonly summaries: SummariesService) {}
  @Get() list(@Req() request: AuthenticatedRequest) {
    return this.summaries.list(request.userId!);
  }
  @Get(':id') get(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
  ) {
    return this.summaries.get(request.userId!, id);
  }
  @Post() request(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.summaries.request(
      request.userId!,
      this.summaries.parseRequest(body),
    );
  }
}
