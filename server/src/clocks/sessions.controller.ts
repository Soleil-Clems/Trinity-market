import { Body, Controller, Get, Param, Patch, Query } from '@nestjs/common';
import {
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import { CanAccessUser } from '../auth/access/ownership.decorator.js';
import { Roles } from '../auth/access/roles.decorator.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthenticatedUser } from '../auth/current-user.decorator.js';
import type { SessionList, SessionView } from './clocks.service.js';
import { ClocksService } from './clocks.service.js';
import { CorrectSessionDto, SessionsQueryDto } from './dto/sessions.dto.js';

@ApiTags('sessions')
@ApiUnauthorizedResponse({ description: 'Non authentifié' })
@ApiForbiddenResponse({ description: 'Hors de son périmètre' })
@ApiUnprocessableEntityResponse({ description: 'Entrée invalide' })
@Controller()
export class SessionsController {
  constructor(private readonly clocks: ClocksService) {}

  @Get('users/:id/sessions')
  @CanAccessUser()
  @ApiOperation({
    summary: 'Arrivées et départs d’un utilisateur',
    description:
      'Sessions qui chevauchent la période `[from, to[` (par défaut les 31 derniers jours, 366 jours au plus), y compris une session commencée avant `from`.',
  })
  @ApiOkResponse()
  list(
    @Param('id') userId: string,
    @Query() query: SessionsQueryDto,
  ): Promise<SessionList> {
    return this.clocks.list(userId, query);
  }

  @Patch('sessions/:id')
  @Roles('MANAGER', 'ADMIN')
  @ApiOperation({
    summary: 'Corrige une session',
    description:
      'Motif obligatoire, avant et après enregistrés dans le journal d’audit. Un manager ne corrige que les membres de ses équipes, et jamais ses propres sessions.',
  })
  @ApiOkResponse({ description: 'Session corrigée' })
  @ApiConflictResponse({
    description: 'La session corrigée chevauche une autre session',
  })
  correct(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') sessionId: string,
    @Body() body: CorrectSessionDto,
  ): Promise<SessionView> {
    return this.clocks.correct(user, sessionId, body);
  }
}
