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
import { PeopleService } from './people.service';

@UseGuards(AuthGuard)
@Controller('people')
export class PeopleController {
  constructor(private readonly people: PeopleService) {}
  @Get() list(@Req() request: AuthenticatedRequest) {
    return this.people.list(request.userId!);
  }
  @Post() create(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.people.create(request.userId!, this.people.parseCreate(body));
  }
  @Get(':id') get(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
  ) {
    return this.people.get(request.userId!, this.people.parseId(id));
  }
  @Patch(':id') update(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.people.update(
      request.userId!,
      this.people.parseId(id),
      this.people.parseUpdate(body),
    );
  }
  @Delete(':id') @HttpCode(204) remove(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
  ) {
    return this.people.remove(request.userId!, this.people.parseId(id));
  }
  @Post(':id/relationships') relationship(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.people.addRelationship(
      request.userId!,
      this.people.parseId(id),
      this.people.parseRelationship(body),
    );
  }
  @Delete(':id/relationships/:relationshipId')
  @HttpCode(204)
  removeRelationship(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
    @Param('relationshipId') relationshipId: string,
  ) {
    return this.people.removeRelationship(
      request.userId!,
      this.people.parseId(id),
      this.people.parseId(relationshipId),
    );
  }
  @Post(':id/important-dates') importantDate(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.people.addDate(
      request.userId!,
      this.people.parseId(id),
      this.people.parseDate(body),
    );
  }
  @Patch(':id/important-dates/:dateId') updateDate(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
    @Param('dateId') dateId: string,
    @Body() body: unknown,
  ) {
    return this.people.updateDate(
      request.userId!,
      this.people.parseId(id),
      this.people.parseId(dateId),
      this.people.parseDate(body),
    );
  }
  @Delete(':id/important-dates/:dateId') @HttpCode(204) removeDate(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
    @Param('dateId') dateId: string,
  ) {
    return this.people.removeDate(
      request.userId!,
      this.people.parseId(id),
      this.people.parseId(dateId),
    );
  }
}
