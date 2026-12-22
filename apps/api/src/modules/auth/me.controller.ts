import { Controller, Get, Req, Res, UseGuards } from '@nestjs/common';
import { IdentityRepository } from '../database/identity.repository';
import { AuthGuard, type AuthenticatedRequest } from './auth.guard';
import { ExportService } from './export.service';

@Controller()
export class MeController {
  constructor(
    private readonly identities: IdentityRepository,
    private readonly exports: ExportService,
  ) {}
  @UseGuards(AuthGuard)
  @Get('me')
  me(@Req() request: AuthenticatedRequest) {
    return this.identities.findProfile(request.userId!);
  }
  @UseGuards(AuthGuard)
  @Get('me/export')
  export(
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true })
    response: { setHeader: (name: string, value: string) => void },
  ) {
    response.setHeader('Cache-Control', 'private, no-store');
    response.setHeader(
      'Content-Disposition',
      'attachment; filename="momentra-export.json"',
    );
    return this.exports.export(request.userId!);
  }
}
