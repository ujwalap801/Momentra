import { Module } from '@nestjs/common';
import { DatabaseService } from './database.service';
import { IdentityRepository } from './identity.repository';

@Module({
  providers: [DatabaseService, IdentityRepository],
  exports: [DatabaseService, IdentityRepository],
})
export class DatabaseModule {}
