import { Controller, Get, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Roles } from '../../../common/decorators/roles.decorator.js';
import { RolesGuard } from '../../../common/guards/roles.guard.js';
import { USER_ROLES } from '../../../common/constants/roles.constants.js';
import { MetricsService } from '../services/metrics.service.js';
import { GlobalMetricsResponseDto } from '../dto/metrics-response.dto.js';

@Controller('api/v1/admin/metrics')
@UseGuards(AuthGuard('admin-jwt'), RolesGuard)
@Roles(USER_ROLES.ADMIN)
export class MetricsController {
  constructor(private readonly metricsService: MetricsService) {}

  @Get()
  async getMetrics(): Promise<GlobalMetricsResponseDto> {
    return this.metricsService.getGlobalMetrics();
  }
}
