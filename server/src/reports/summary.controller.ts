import { Controller, Get, Param, Query } from '@nestjs/common';
import {
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import { CanAccessUser } from '../auth/access/ownership.decorator.js';
import { SummaryQueryDto } from './dto/summary.dto.js';
import type { HoursSummary } from './hours-summary.js';
import { SummaryService } from './summary.service.js';

@ApiTags('reports')
@Controller('users/:id/summary')
export class SummaryController {
  constructor(private readonly summaries: SummaryService) {}

  @Get()
  @CanAccessUser()
  @ApiOperation({
    summary: 'Résumé des heures d’un employé',
    description:
      'Minutes travaillées par jour ou par semaine (lundi-dimanche) entre `from` et `to` inclus, dans le fuseau de l’employé. Les sessions ouvertes sont exclues et listées à part. L’écart au contrat n’est donné que pour les semaines complètes ; les absences sont signalées sans le modifier.',
  })
  @ApiOkResponse()
  @ApiUnauthorizedResponse({ description: 'Non authentifié' })
  @ApiForbiddenResponse({ description: 'Hors de son périmètre' })
  @ApiNotFoundResponse({ description: 'Utilisateur inconnu (admin)' })
  @ApiUnprocessableEntityResponse({
    description: 'Dates invalides, inversées ou période de plus de 366 jours',
  })
  summary(
    @Param('id') userId: string,
    @Query() query: SummaryQueryDto,
  ): Promise<HoursSummary> {
    return this.summaries.summary(userId, query);
  }
}
