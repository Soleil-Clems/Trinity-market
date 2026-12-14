import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import { Roles } from '../auth/access/roles.decorator.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthenticatedUser } from '../auth/current-user.decorator.js';
import type { CorrectionRequestView } from './correction-requests.service.js';
import { CorrectionRequestsService } from './correction-requests.service.js';
import {
  ApproveCorrectionRequestDto,
  CreateCorrectionRequestDto,
  ListCorrectionRequestsQueryDto,
  RejectCorrectionRequestDto,
} from './dto/correction-requests.dto.js';

@ApiTags('correction-requests')
@ApiUnauthorizedResponse({ description: 'Non authentifié' })
@ApiUnprocessableEntityResponse({ description: 'Entrée invalide' })
@Controller('correction-requests')
export class CorrectionRequestsController {
  constructor(private readonly requests: CorrectionRequestsService) {}

  @Get()
  @ApiOperation({
    summary: 'Demandes de correction',
    description:
      'Un employé reçoit les siennes ; un manager celles des membres de ses équipes, un admin celles de tout le monde, sans les leurs.',
  })
  @ApiOkResponse()
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListCorrectionRequestsQueryDto,
  ): Promise<CorrectionRequestView[]> {
    return this.requests.list(user, query.status);
  }

  @Post()
  @ApiOperation({
    summary: 'Demande la correction d’une journée',
    description:
      'Heures d’arrivée et de départ souhaitées pour une journée passée, avec un motif. Une seule demande en attente par jour.',
  })
  @ApiCreatedResponse({ description: 'Demande envoyée au manager' })
  @ApiConflictResponse({
    description: 'Une demande est déjà en attente pour ce jour',
  })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreateCorrectionRequestDto,
  ): Promise<CorrectionRequestView> {
    return this.requests.create(user, body);
  }

  @Post(':id/approve')
  @Roles('MANAGER', 'ADMIN')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Applique une demande de correction',
    description:
      'Corrige l’arrivée et le départ de la journée, ou crée la session si la journée n’en a pas, et l’écrit dans le journal d’audit avec le motif de l’employé.',
  })
  @ApiOkResponse({ description: 'Demande appliquée' })
  @ApiForbiddenResponse({
    description: 'Hors de son périmètre, ou sa propre demande',
  })
  @ApiConflictResponse({
    description: 'Demande déjà traitée, ou chevauchement',
  })
  approve(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') requestId: string,
    @Body() body: ApproveCorrectionRequestDto,
  ): Promise<CorrectionRequestView> {
    return this.requests.approve(user, requestId, body.comment);
  }

  @Post(':id/reject')
  @Roles('MANAGER', 'ADMIN')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Refuse une demande de correction',
    description: 'Le motif du refus est visible par l’employé.',
  })
  @ApiOkResponse({ description: 'Demande refusée' })
  @ApiForbiddenResponse({
    description: 'Hors de son périmètre, ou sa propre demande',
  })
  @ApiConflictResponse({ description: 'Demande déjà traitée' })
  reject(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') requestId: string,
    @Body() body: RejectCorrectionRequestDto,
  ): Promise<CorrectionRequestView> {
    return this.requests.reject(user, requestId, body.comment);
  }
}
