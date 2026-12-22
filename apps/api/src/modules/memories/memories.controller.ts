import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
  PayloadTooLargeException,
} from '@nestjs/common';
import { AuthGuard, type AuthenticatedRequest } from '../auth/auth.guard';
import { MemoriesService } from './memories.service';
import { VoiceService } from './voice.service';
import { DocumentService } from './document.service';
import { Limit, RateLimitGuard } from '../security/rate-limit.guard';
@UseGuards(AuthGuard, RateLimitGuard)
@Controller('memories')
export class MemoriesController {
  constructor(
    private readonly memories: MemoriesService,
    private readonly voice: VoiceService,
    private readonly documents: DocumentService,
  ) {}
  @Get() list(
    @Req() request: AuthenticatedRequest,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.memories.list(request.userId!, from, to);
  }
  @Post() create(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.memories.create(
      request.userId!,
      this.memories.parseCreate(body),
    );
  }
  @Limit('voice')
  @Post('voice')
  async createVoice(
    @Req() request: AuthenticatedRequest & AsyncIterable<Buffer>,
    @Headers('content-type') mime: string,
    @Headers('x-request-id') requestId: string,
    @Headers('x-local-date') localDate?: string,
  ) {
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of request) {
      size += chunk.length;
      if (size > 5_000_000)
        throw new PayloadTooLargeException('Recording exceeds 5 MB');
      chunks.push(chunk);
    }
    return this.voice.create(
      request.userId!,
      this.voice.parseRequest({
        requestId,
        ...(localDate ? { localDate } : {}),
      }),
      { buffer: Buffer.concat(chunks), size, mimetype: mime ?? '' },
    );
  }
  @Limit('voice')
  @Post('file')
  async createDocument(
    @Req() request: AuthenticatedRequest & AsyncIterable<Buffer>,
    @Headers('content-type') mime: string,
    @Headers('x-request-id') requestId: string,
    @Headers('x-filename') filename: string,
    @Headers('x-local-date') localDate?: string,
  ) {
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of request) {
      size += chunk.length;
      if (size > 5_000_000)
        throw new PayloadTooLargeException('Document exceeds 5 MB');
      chunks.push(chunk);
    }
    return this.documents.create(
      request.userId!,
      this.documents.parseRequest({
        requestId,
        filename,
        ...(localDate ? { localDate } : {}),
      }),
      { buffer: Buffer.concat(chunks), size, mimetype: mime ?? '' },
    );
  }
  @Get(':id/file')
  async document(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
    @Res()
    response: {
      setHeader: (name: string, value: string | number) => void;
      send: (data: Buffer) => void;
    },
  ) {
    const { data, mime, filename } = await this.documents.download(
      request.userId!,
      id,
    );
    response.setHeader('Content-Type', mime);
    response.setHeader('Content-Length', data.length);
    response.setHeader(
      'Content-Disposition',
      `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
    );
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Cache-Control', 'private, no-store');
    response.send(data);
  }
  @Limit('voice')
  @Post(':id/transcribe')
  @HttpCode(200)
  retryVoice(@Req() request: AuthenticatedRequest, @Param('id') id: string) {
    return this.voice.retry(request.userId!, id);
  }
  @Get(':id/audio')
  async audio(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
    @Res()
    response: {
      setHeader: (name: string, value: string | number) => void;
      send: (data: Buffer) => void;
    },
  ) {
    const { data, mime } = await this.voice.audio(request.userId!, id);
    response.setHeader('Content-Type', mime);
    response.setHeader('Content-Length', data.length);
    response.setHeader('Cache-Control', 'private, no-store');
    response.send(data);
  }
  @Get(':id') get(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
  ) {
    return this.memories.get(request.userId!, this.memories.parseId(id));
  }
  @Patch(':id') update(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.memories.update(
      request.userId!,
      this.memories.parseId(id),
      this.memories.parseUpdate(body),
    );
  }
  @Delete(':id') @HttpCode(204) remove(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
  ) {
    return this.memories.remove(request.userId!, this.memories.parseId(id));
  }
}
