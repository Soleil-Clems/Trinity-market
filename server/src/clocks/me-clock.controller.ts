import { Controller, Get, HttpCode, HttpStatus, Post } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthenticatedUser } from '../auth/current-user.decorator.js';
import type { ClockState } from './clock-state.js';
import { ClocksService } from './clocks.service.js';

@ApiTags('me')
@ApiUnauthorizedResponse({ description: 'Non authentifié' })
@Controller('me/clock')
export class MeClockController {
  constructor(private readonly clocks: ClocksService) {}

  @Get()
  @ApiOperation({
    summary: 'État du pointage de l’utilisateur connecté',
    description:
      '`OUT`, ou `IN` avec la session en cours. `forgotten` signale une session ouverte depuis 13 h ou plus : elle n’est jamais clôturée automatiquement.',
  })
  @ApiOkResponse()
  current(@CurrentUser() user: AuthenticatedUser): Promise<ClockState> {
    return this.clocks.current(user.id);
  }

  @Post()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Pointe une arrivée ou un départ',
    description:
      'Bascule OUT → IN → OUT à l’heure du serveur. Un second appel dans les 10 secondes ne change rien et renvoie l’état courant (double clic).',
  })
  @ApiOkResponse({ description: 'État après le pointage' })
  toggle(@CurrentUser() user: AuthenticatedUser): Promise<ClockState> {
    return this.clocks.toggle(user.id);
  }
}
