import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { MeController } from './me.controller';
import { AuthGuard } from './auth.guard';
import { AuthService } from './auth.service';
import { DatabaseModule } from '../database/database.module';
import { ExportService } from './export.service';

@Module({
  imports: [DatabaseModule],
  controllers: [AuthController, MeController],
  providers: [AuthService, AuthGuard, ExportService],
  exports: [AuthGuard, AuthService],
})
export class AuthModule {}
