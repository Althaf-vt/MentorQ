import { Controller, Get, Post, Body, Param, Patch, UseGuards, Request } from '@nestjs/common';
import { TicketsService } from '../services/tickets.service.js';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard.js';
import { Roles } from '../../../common/decorators/roles.decorator.js';
import { RolesGuard } from '../../../common/guards/roles.guard.js';
import { USER_ROLES } from '../../../common/constants/roles.constants.js';
import { CreateTicketDto } from '../dto/create-ticket.dto.js';
import { ResolveGuidanceDto } from '../dto/resolve-guidance.dto.js';
import { CancelTicketDto } from '../dto/cancel-ticket.dto.js';
import {
  TicketResponseDto,
  TicketQueuePositionResponseDto,
} from '../dto/ticket-response.dto.js';
import { TicketDtoMapper } from '../mappers/ticket.dto-mapper.js';
import type { AuthenticatedRequest } from '../../../common/types/authenticated-request.type.js';

@Controller('api/v1/tickets')
@UseGuards(JwtAuthGuard, RolesGuard)
export class TicketsController {
  constructor(private readonly ticketsService: TicketsService) {}

  @Post()
  @Roles(USER_ROLES.STUDENT)
  async create(
    @Request() req: AuthenticatedRequest,
    @Body() body: CreateTicketDto,
  ): Promise<TicketResponseDto> {
    const ticket = await this.ticketsService.createTicket(req.user.id, body);
    return TicketDtoMapper.toResponseDto(ticket);
  }

  @Get('pool/pending')
  @Roles(USER_ROLES.MENTOR, USER_ROLES.ADMIN)
  async getPendingPool(): Promise<TicketResponseDto[]> {
    const tickets = await this.ticketsService.getPendingPool();
    return TicketDtoMapper.toResponseDtoList(tickets);
  }

  @Post(':id/claim')
  @Roles(USER_ROLES.MENTOR)
  async claim(
    @Request() req: AuthenticatedRequest,
    @Param('id') id: string,
  ): Promise<TicketResponseDto> {
    const ticket = await this.ticketsService.claimTicket(id, req.user);
    return TicketDtoMapper.toResponseDto(ticket);
  }

  @Get('student')
  @Roles(USER_ROLES.STUDENT)
  async getStudentTickets(
    @Request() req: AuthenticatedRequest,
  ): Promise<TicketResponseDto[]> {
    const tickets = await this.ticketsService.getStudentTickets(req.user.id);
    return TicketDtoMapper.toResponseDtoList(tickets);
  }

  @Get('mentor')
  @Roles(USER_ROLES.MENTOR)
  async getMentorTickets(
    @Request() req: AuthenticatedRequest,
  ): Promise<TicketResponseDto[]> {
    const tickets = await this.ticketsService.getMentorTickets(req.user.id);
    return TicketDtoMapper.toResponseDtoList(tickets);
  }

  @Get(':id')
  async getById(
    @Request() req: AuthenticatedRequest,
    @Param('id') id: string,
  ): Promise<TicketResponseDto> {
    const ticket = await this.ticketsService.getTicketById(id, req.user);
    return TicketDtoMapper.toResponseDto(ticket);
  }

  @Patch(':id/resolve-with-guidance')
  @Roles(USER_ROLES.MENTOR)
  async resolveWithGuidance(
    @Request() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: ResolveGuidanceDto,
  ): Promise<TicketResponseDto> {
    const ticket = await this.ticketsService.resolveWithGuidance(
      id,
      req.user,
      body.message,
    );
    return TicketDtoMapper.toResponseDto(ticket);
  }

  @Patch(':id/status')
  async cancelTicket(
    @Request() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: CancelTicketDto,
  ): Promise<TicketResponseDto> {
    const ticket = await this.ticketsService.cancelTicket(
      id,
      req.user,
      body.feedback_note,
    );
    return TicketDtoMapper.toResponseDto(ticket);
  }

  @Get(':id/queue-position')
  async getQueuePosition(
    @Request() req: AuthenticatedRequest,
    @Param('id') id: string,
  ): Promise<TicketQueuePositionResponseDto> {
    const position = await this.ticketsService.getQueuePosition(id, req.user);
    return TicketDtoMapper.toQueuePositionDto(position);
  }
}
