import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ClocksService } from './clocks.service.js';
import { MeClockController } from './me-clock.controller.js';
import { SessionsController } from './sessions.controller.js';

@Module({
  imports: [AuthModule],
  controllers: [MeClockController, SessionsController],
  providers: [ClocksService],
})
export class ClocksModule {}
