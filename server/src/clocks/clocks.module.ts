import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ClocksService } from './clocks.service.js';
import { CorrectionRequestsController } from './correction-requests.controller.js';
import { CorrectionRequestsService } from './correction-requests.service.js';
import { MeClockController } from './me-clock.controller.js';
import { SessionsController } from './sessions.controller.js';

@Module({
  imports: [AuthModule],
  controllers: [
    MeClockController,
    SessionsController,
    CorrectionRequestsController,
  ],
  providers: [ClocksService, CorrectionRequestsService],
})
export class ClocksModule {}
